"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ensureInstances } from "@/lib/classes";
import { assertAdmin, STAFF_ROLES } from "@/lib/auth/guards";
import { recordAudit } from "@/lib/audit";
import { normalizeHex } from "@/lib/color";
import { parseMoneyToCents } from "@/lib/money";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { hashPassword } from "@/lib/auth/password";
import { generateTempPassword } from "@/lib/auth/temp-password";
import { notify, notifyPlatformAdmins } from "@/lib/notifications";
import { hasSeo } from "@/lib/seo/business";
import { FLAGS, isFlagKey, isOn } from "@/lib/flags";
import { disconnectMercadoPago } from "@/lib/payments/mercadopago-oauth";
import { brandByKey } from "@/lib/brand/registry";
import { appUrlFor } from "@/lib/brand/url";
import { deleteLogo, readLogo, storeLogo, storePageImage } from "@/lib/logo/store";
import { CHIPS_MAX, GALLERY_MAX, PAGE_FONTS, PAGE_STYLES, sectionsAvailable } from "@/lib/page-style";
import { beautyPlan } from "@/lib/billing/beauty";
import { studioVerticals } from "@/lib/verticals";
import { isMixedNow, offersNow } from "@/lib/verticals-server";

export type ActionState = {
  error?: string;
  ok?: boolean;
  /**
   * Shown to the inviter exactly once, so a new instructor can be signed in on
   * the spot. Never stored in plaintext and never logged.
   */
  tempPassword?: string;
} | null;

function revalidateSettings() {
  revalidatePath("/[locale]/(app)/settings", "page");
  revalidatePath("/[locale]/(app)", "layout");
}

const studioSchema = z.object({
  name: z.string().trim().min(2).max(80),
  timezone: z.string().trim().min(1).max(60),
  currency: z.string().trim().length(3),
  locale: z.enum(["es", "en"]),
  accentColor: z.string().trim(),
  whatsappNumber: z.string().trim().max(25).optional(),
});

export async function updateStudioAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await assertAdmin();
  const parsed = studioSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "generic" };

  const logo = await readLogo(formData.get("logo"));
  if (logo === "invalid") return { error: "logoInvalid" };
  if (logo === "tooBig") return { error: "logoTooBig" };
  const removeLogo = !logo && formData.get("logoRemove") === "1";

  const logoUrl = logo ? await storeLogo(user.studioId, logo) : undefined;
  if (removeLogo) await deleteLogo(user.studioId);

  await db.studio.update({
    where: { id: user.studioId },
    data: {
      name: parsed.data.name,
      timezone: parsed.data.timezone,
      currency: parsed.data.currency.toUpperCase(),
      locale: parsed.data.locale,
      accentColor: normalizeHex(parsed.data.accentColor),
      ...(logoUrl && { logoUrl }),
      ...(removeLogo && { logoUrl: null }),
      // Stored as typed; wa.me links strip everything but digits.
      whatsappNumber: parsed.data.whatsappNumber?.trim() || null,
    },
  });

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.update",
    entityType: "Studio",
    entityId: user.studioId,
    metadata: { name: parsed.data.name },
  });

  revalidateSettings();
  return { ok: true };
}

const rulesSchema = z.object({
  cancellationCutoffHours: z.coerce.number().int().min(0).max(168),
  reminderHoursBefore: z.coerce.number().int().min(1).max(168),
  waitlistClaimWindowMins: z.coerce.number().int().min(5).max(1440),
  noShowLimit: z.coerce.number().int().min(0).max(50),
  monthlyChangesAllowed: z.coerce.number().int().min(0).max(31),
  bookingOpensDaysAhead: z.coerce.number().int().min(1).max(365),
});

export async function updateRulesAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await assertAdmin();
  const parsed = rulesSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "generic" };

  const studio = await db.studio.update({
    where: { id: user.studioId },
    data: parsed.data,
  });

  /*
    Widening how far ahead booking opens needs the extra weeks generated now,
    not whenever the calendar next falls stale — the admin is about to look.
  */
  await ensureInstances(studio, new Date(), { force: true });

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.update_rules",
    entityType: "Studio",
    entityId: user.studioId,
    metadata: parsed.data,
  });

  revalidateSettings();
  return { ok: true };
}

const locationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  address: z.string().trim().max(200).optional(),
});

export async function createLocationAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await assertAdmin();
  const parsed = locationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "generic" };

  // Temppo Beauty sells sucursales by plan: Salón has as many as she wants.
  if (user.studio.brand === "beauty") {
    const plan = user.studio.plan === "TRIAL" ? "STUDIO" : user.studio.plan;
    const limit = beautyPlan(plan).locations;
    const active = await db.location.count({ where: { studioId: user.studioId, isActive: true } });
    if (limit !== null && active >= limit) return { error: "locationLimit" };
  }

  const created = await db.location.create({
    data: {
      studioId: user.studioId,
      name: parsed.data.name,
      address: parsed.data.address || null,
    },
  });

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "location.create",
    entityType: "Location",
    entityId: created.id,
    metadata: { name: parsed.data.name },
  });

  revalidateSettings();
  return { ok: true };
}

/** Renames a sucursal or changes its address. Bookings already made show the new one. */
export async function updateLocationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  const parsed = locationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "generic" };
  const location = await db.location.findFirst({ where: { id: String(formData.get("id") ?? ""), studioId: user.studioId, isActive: true } });
  if (!location) return { error: "generic" };

  await db.location.update({
    where: { id: location.id },
    data: { name: parsed.data.name, address: parsed.data.address || null },
  });
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "location.update",
    entityType: "Location",
    entityId: location.id,
    metadata: { from: location.name, to: parsed.data.name },
  });

  // The name shows up top, in the agenda and on the booking page.
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Removes a sucursal from use: no longer offered, chosen or filtered by. Its
 * history stays (past appointments and classes keep it), and nothing is
 * archived while it still has bookings or classes ahead — those must move
 * first, or nobody would know where to go.
 */
export async function archiveLocationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  const location = await db.location.findFirst({ where: { id: String(formData.get("id") ?? ""), studioId: user.studioId, isActive: true } });
  if (!location) return { error: "generic" };
  const now = new Date();

  const [appointments, classes] = await Promise.all([
    db.appointment.count({ where: { locationId: location.id, startsAt: { gt: now }, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } } }),
    db.classInstance.count({ where: { locationId: location.id, startsAt: { gt: now }, status: "SCHEDULED" } }),
  ]);
  if (appointments) return { error: "locationHasAppointments" };
  if (classes) return { error: "locationHasClasses" };

  await db.$transaction([
    db.location.update({ where: { id: location.id }, data: { isActive: false } }),
    // Its shifts go with it: nobody works at a place that is closed.
    db.workingHours.deleteMany({ where: { locationId: location.id } }),
    // Weekly classes stop being generated there.
    db.classTemplate.updateMany({ where: { locationId: location.id, isActive: true }, data: { isActive: false } }),
  ]);

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "location.archive",
    entityType: "Location",
    entityId: location.id,
    metadata: { name: location.name },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

const memberSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(["ADMIN", "INSTRUCTOR"]),
  payPerClass: z.string().optional(),
});

/**
 * Creates the account, hands back a one-time password and emails a magic link.
 *
 * The link alone was not enough. It only works if mail is configured and
 * actually lands — and when it doesn't, the account exists but nobody can get
 * into it, which looks from the outside like the invite did nothing at all.
 * Staff now get what students already got: a password to read out, and a forced
 * change on first sign-in so it never becomes a permanent one.
 */
export async function inviteMemberAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await assertAdmin();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.path[0] === "email" ? "invalidEmail" : "generic" };
  }

  // Temppo Beauty sells professionals by plan: the trial is Equipo.
  if (user.studio.brand === "beauty") {
    const plan = user.studio.plan === "TRIAL" ? "STUDIO" : user.studio.plan;
    const limit = beautyPlan(plan).professionals;
    const active = await db.user.count({ where: { studioId: user.studioId, isActive: true, role: { in: STAFF_ROLES } } });
    if (limit !== null && active >= limit) return { error: plan === "ESSENTIAL" ? "memberLimitSolo" : "memberLimitTeam" };
  }

  // Scoped to the studio: the same person may already be staff somewhere else.
  // Someone taken off the team comes back with her history, invited afresh.
  const existing = await db.user.findFirst({ where: { studioId: user.studioId, email: parsed.data.email } });
  const returning = existing && !existing.isActive && STAFF_ROLES.includes(existing.role) ? existing : null;
  if (existing && !returning) return { error: "emailTaken" };

  const payPerClassCents = parsed.data.payPerClass
    ? parseMoneyToCents(parsed.data.payPerClass)
    : null;

  const tempPassword = generateTempPassword();

  const passwordHash = await hashPassword(tempPassword);
  const created = returning
    ? await db.user.update({
        where: { id: returning.id },
        data: {
          isActive: true,
          name: parsed.data.name,
          role: parsed.data.role,
          passwordHash,
          mustChangePassword: true,
          ...(parsed.data.role === "INSTRUCTOR"
            ? { instructorProfile: { upsert: { create: { payPerClassCents }, update: { payPerClassCents } } } }
            : {}),
        },
      })
    : await db.user.create({
        data: {
          studioId: user.studioId,
          email: parsed.data.email,
          name: parsed.data.name,
          role: parsed.data.role,
          passwordHash,
          mustChangePassword: true,
          ...(parsed.data.role === "INSTRUCTOR"
            ? { instructorProfile: { create: { payPerClassCents } } }
            : {}),
        },
      });

  /*
    A professional at an appointment business is bookable only with hours and
    the services she does. Starting her with the inviter's week and every
    service that names who does it means she shows up in the agenda and on
    the booking page from day one; both are adjusted afterwards in Horarios
    and Servicios.
  */
  /*
    In a business with turnos and clases, the owner says what she does: only a
    professional who does appointments is put on the booking page.
  */
  const works = String(formData.get("works") ?? "");
  const doesAppointments =
    parsed.data.role === "INSTRUCTOR" &&
    (await offersNow(user.studio, "APPOINTMENTS")) &&
    (works ? works !== "classes" : user.studio.vertical === "APPOINTMENTS");
  if (doesAppointments) {
    const week = await db.workingHours.findMany({ where: { studioId: user.studioId, staffId: user.id } });
    if (week.length) {
      await db.workingHours.createMany({
        data: week.map((h) => ({ studioId: user.studioId, staffId: created.id, weekday: h.weekday, startMin: h.startMin, endMin: h.endMin })),
      });
    }
    const assigned = await db.service.findMany({
      where: { studioId: user.studioId, isActive: true, staff: { some: {} } },
      select: { id: true },
    });
    if (assigned.length) {
      await db.serviceStaff.createMany({
        data: assigned.map((svc) => ({ serviceId: svc.id, staffId: created.id })),
        skipDuplicates: true,
      });
    }
  }

  const token = generateToken();
  await db.verificationToken.create({
    data: {
      userId: created.id,
      tokenHash: hashToken(token),
      purpose: "MAGIC_LINK",
      expiresAt: new Date(Date.now() + 7 * 86_400_000), // invites get a longer window
    },
  });

  // The link opens on the studio's own brand, where its staff sign in.
  const base = appUrlFor(user.studio);
  const product = brandByKey(user.studio.brand).name;
  await notify({
    studioId: user.studioId,
    to: created.email,
    template: "team_invite",
    subject: `${user.studio.name} — ${product}`,
    body: `Hola ${created.name},\n\n${user.name} te invitó a gestionar ${user.studio.name} en ${product}.\n\nEntrá acá: ${base}/api/auth/magic?token=${token}&locale=${user.studio.locale}`,
    relatedType: "User",
    relatedId: created.id,
  });

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: returning ? "team.reinvite" : "team.invite",
    entityType: "User",
    entityId: created.id,
    metadata: { email: parsed.data.email, role: parsed.data.role },
  });

  revalidateSettings();
  // The plaintext exists only in this response — not in the database, not in a log.
  return { ok: true, tempPassword };
}

/** Unlinks the studio's Mercado Pago: online deposits go back to the platform's account. */
/**
 * «Eliminar» on a member of the team. Not a real delete — that would take her
 * appointments' history with it — but she can no longer sign in, nor be
 * booked, and her hours go. Refused while she still has clients or classes
 * ahead: those must move first, or someone turns up to nobody.
 */
export async function removeMemberAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  const member = await db.user.findFirst({
    where: { id: String(formData.get("id") ?? ""), studioId: user.studioId, isActive: true, role: { in: STAFF_ROLES } },
  });
  // The owner stays, and nobody locks herself out.
  if (!member || member.role === "OWNER" || member.id === user.id) return { error: "generic" };

  const now = new Date();
  const [appointments, classes] = await Promise.all([
    db.appointment.count({ where: { staffId: member.id, startsAt: { gt: now }, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } } }),
    db.classInstance.count({ where: { instructor: { userId: member.id }, startsAt: { gt: now }, status: "SCHEDULED" } }),
  ]);
  if (appointments) return { error: "memberHasAppointments" };
  if (classes) return { error: "memberHasClasses" };

  await db.$transaction([
    db.user.update({ where: { id: member.id }, data: { isActive: false } }),
    db.workingHours.deleteMany({ where: { staffId: member.id } }),
  ]);

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "team.remove",
    entityType: "User",
    entityId: member.id,
    metadata: { email: member.email, role: member.role },
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function disconnectMercadoPagoAction() {
  const user = await assertAdmin();
  await disconnectMercadoPago(user.studioId);
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.mercadopago_disconnected",
    entityType: "Studio",
    entityId: user.studioId,
  });
  revalidatePath("/[locale]/(app)/settings", "page");
}

/**
 * Turns automatic WhatsApp on or off for the studio's clients. Only within a
 * quota the plan already gives: how many messages a month is the platform's
 * call (each one costs us), whether to use them is the studio's.
 */
export async function setWhatsAppAutoAction(formData: FormData) {
  const user = await assertAdmin();
  const on = formData.get("on") === "1";
  if (!(await offersNow(user.studio, "APPOINTMENTS"))) return;
  const changed = await db.studio.updateMany({
    where: { id: user.studioId, ...(on ? { waMonthlyQuota: { gt: 0 } } : {}) },
    data: { waMode: on ? "CLOUD" : "LINK" },
  });
  if (!changed.count) return;
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: on ? "studio.whatsapp_auto_on" : "studio.whatsapp_auto_off",
    entityType: "Studio",
    entityId: user.studioId,
  });
  revalidatePath("/[locale]/(app)/settings", "page");
}

/*
  The attendance card's rule. What a prize can be depends on the business: a
  class only where there are packs, a coupon only where bookings take coupons
  (a club's courts don't), a gift anywhere.
*/
const loyaltySchema = z.object({
  isActive: z.literal("on").optional(),
  stampsNeeded: z.coerce.number().int().min(2).max(50),
  rewardKind: z.enum(["CREDIT", "DISCOUNT", "GIFT"]),
  percentOff: z.coerce.number().int().min(5).max(100).optional().or(z.literal("").transform(() => undefined)),
  giftText: z.string().trim().max(80).optional(),
});

const LOYALTY_KINDS = {
  CLASSES: ["CREDIT", "DISCOUNT", "GIFT"],
  APPOINTMENTS: ["DISCOUNT", "GIFT"],
  VENUES: ["GIFT"],
} as const;

export async function updateLoyaltyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  const parsed = loyaltySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "generic" };
  const v = parsed.data;
  const kinds = (await isMixedNow(user.studio)) ? studioVerticals(user.studio) : [user.studio.vertical];
  if (!kinds.some((k) => (LOYALTY_KINDS[k] as readonly string[]).includes(v.rewardKind))) return { error: "generic" };
  if (v.rewardKind === "DISCOUNT" && !v.percentOff) return { error: "loyaltyPercent" };
  if (v.rewardKind === "GIFT" && !v.giftText) return { error: "loyaltyGift" };

  const data = {
    isActive: v.isActive === "on",
    stampsNeeded: v.stampsNeeded,
    rewardKind: v.rewardKind,
    percentOff: v.rewardKind === "DISCOUNT" ? v.percentOff! : null,
    giftText: v.rewardKind === "GIFT" ? v.giftText! : null,
  };
  await db.loyaltyProgram.upsert({
    where: { studioId: user.studioId },
    // Counting starts today: switching it on never hands out prizes for old visits.
    create: { studioId: user.studioId, ...data },
    update: data,
  });

  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.update_loyalty",
    entityType: "Studio",
    entityId: user.studioId,
    metadata: data,
  });

  revalidateSettings();
  return { ok: true };
}

/*
  "Tu página en Google": what the business says about itself, where it is and
  its Instagram. Only with the extra on; without it there is nothing to show.
*/
const seoSchema = z.object({
  about: z.string().trim().max(400).optional(),
  seoArea: z.string().trim().max(80).optional(),
  instagram: z
    .string()
    .trim()
    .max(60)
    // "@studiolu", "instagram.com/studiolu/" or "studiolu" all mean the same account.
    .transform((v) => v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, ""))
    .refine((v) => v === "" || /^[A-Za-z0-9._]{1,30}$/.test(v), "instagram")
    .optional(),
});

export async function updateSeoAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  if (!(await hasSeo(user.studio))) return { error: "generic" };
  const parsed = seoSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "instagram") ? "instagram" : "generic" };
  const data = {
    about: parsed.data.about || null,
    seoArea: parsed.data.seoArea || null,
    instagram: parsed.data.instagram || null,
  };
  await db.studio.update({ where: { id: user.studioId }, data });
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.update_seo",
    entityType: "Studio",
    entityId: user.studioId,
  });
  revalidateSettings();
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * The owner wants an extra. Turning one on is the platform's call (it is
 * billed apart), so this only tells whoever runs the platform, once.
 */
export async function requestExtraAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  const extra = String(formData.get("extra") ?? "");
  if (!isFlagKey(extra) || !FLAGS[extra].requestable) return { error: "generic" };
  if (await isOn(user.studio, extra)) return { ok: true };
  await notifyPlatformAdmins(user.studioId, {
    template: "extra_request_ops",
    subject: `Pedido de extra — ${user.studio.name}: ${FLAGS[extra].label}`,
    body: `${user.name} (${user.studio.name}) quiere activar "${FLAGS[extra].label}". Se activa desde la consola, en la ficha del negocio.`,
    relatedType: "Studio",
    relatedId: user.studioId,
  });
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.request_extra",
    entityType: "Studio",
    entityId: user.studioId,
    metadata: { extra },
  });
  return { ok: true };
}

/*
  What the business offers: its main product always, plus any of the others.
  Only the owner decides, and only while the "mixed" flag is on for her
  business. Switching a product off hides it and never deletes anything; it
  is refused while that product still has bookings ahead, so no client is
  left holding a booking the business can no longer see.
*/
const VERTICALS = ["APPOINTMENTS", "CLASSES", "VENUES"] as const;

export async function setVerticalsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertAdmin();
  if (user.role !== "OWNER") return { error: "generic" };
  const studio = user.studio;
  if (!(await isOn(studio, "mixed"))) return { error: "generic" };

  const chosen = new Set(formData.getAll("verticals").map(String));
  // Turnos and clases combine. Canchas is its own product: it can be kept or
  // switched off where it was already on, never added here.
  if (studio.vertical === "VENUES") return { error: "generic" };
  const had = studioVerticals(studio);
  const next = VERTICALS.filter((v) => v === studio.vertical || (chosen.has(v) && (v !== "VENUES" || had.includes(v))));
  const dropped = studioVerticals(studio).filter((v) => !next.includes(v));

  const now = new Date();
  for (const v of dropped) {
    const ahead =
      v === "APPOINTMENTS"
        ? await db.appointment.count({ where: { studioId: studio.id, startsAt: { gt: now }, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } } })
        : v === "VENUES"
          ? await db.rental.count({ where: { studioId: studio.id, startsAt: { gt: now }, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } } })
          : await db.booking.count({ where: { studioId: studio.id, status: "BOOKED", classInstance: { startsAt: { gt: now } } } });
    if (ahead) return { error: `verticalHasBookings${v}` };
  }

  await db.studio.update({ where: { id: studio.id }, data: { verticals: next } });
  await recordAudit({
    studioId: studio.id,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.verticals",
    entityType: "Studio",
    entityId: studio.id,
    metadata: { verticals: next },
  });
  revalidateSettings();
  return { ok: true };
}

/*
  "Tu página": the look of the public page. Behind the "page_styles" flag.
*/
const pageSchema = z.object({
  pageStyle: z.enum(PAGE_STYLES),
  pageFont: z.enum(PAGE_FONTS),
  pageTagline: z.string().trim().max(120).optional(),
  pageNotice: z.string().trim().max(100).optional(),
  pageQuote: z.string().trim().max(200).optional(),
  pageQuoteBy: z.string().trim().max(40).optional(),
  instagram: z
    .string()
    .trim()
    .max(60)
    .transform((v) => v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, ""))
    .refine((v) => v === "" || /^[A-Za-z0-9._]{1,30}$/.test(v), "instagram")
    .optional(),
});

async function assertPageAdmin() {
  const user = await assertAdmin();
  if (!(await isOn(user.studio, "page_styles"))) throw new Error("FORBIDDEN");
  return user;
}

export async function updatePageAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await assertPageAdmin();
  const parsed = pageSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "instagram") ? "instagram" : "generic" };
  const v = parsed.data;
  const chips = formData
    .getAll("chip")
    .map((c) => String(c).trim().slice(0, 28))
    .filter(Boolean)
    .slice(0, CHIPS_MAX);
  // In the order she left them; only the ones this kind of business has.
  const allowed = sectionsAvailable(user.studio.vertical) as string[];
  const sections = [...new Set(formData.getAll("section").map(String))].filter((k) => allowed.includes(k));

  await db.studio.update({
    where: { id: user.studioId },
    data: {
      pageStyle: v.pageStyle,
      pageFont: v.pageFont,
      pageTagline: v.pageTagline || null,
      pageNotice: v.pageNotice || null,
      pageQuote: v.pageQuote || null,
      pageQuoteBy: v.pageQuoteBy || null,
      pageChips: chips,
      // None ticked is a choice too: keep one key no section uses, so the style's default doesn't come back.
      pageSections: sections.length ? sections : ["none"],
      ...(v.instagram !== undefined ? { instagram: v.instagram || null } : {}),
    },
  });
  await recordAudit({
    studioId: user.studioId,
    actorId: user.id,
    actorLabel: user.name,
    action: "studio.update_page",
    entityType: "Studio",
    entityId: user.studioId,
    metadata: { style: v.pageStyle, font: v.pageFont, sections },
  });
  revalidateSettings();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** A cover (replacing the one there) or one more gallery picture. */
export async function addPageImageAction(formData: FormData): Promise<{ error?: string; id?: string }> {
  const user = await assertPageAdmin();
  const kind = formData.get("kind") === "COVER" ? "COVER" : "GALLERY";
  const image = await readLogo(formData.get("image"));
  if (!image) return { error: "photoInvalid" };
  if (image === "tooBig") return { error: "photoTooBig" };
  if (image === "invalid") return { error: "photoInvalid" };

  if (kind === "GALLERY") {
    const count = await db.studioImage.count({ where: { studioId: user.studioId, kind } });
    if (count >= GALLERY_MAX) return { error: "galleryFull" };
  }
  const last = await db.studioImage.findFirst({ where: { studioId: user.studioId, kind }, orderBy: { position: "desc" } });
  const id = await storePageImage(user.studioId, kind, image, (last?.position ?? -1) + 1);
  if (kind === "COVER") await db.studioImage.deleteMany({ where: { studioId: user.studioId, kind, id: { not: id } } });
  revalidateSettings();
  revalidatePath("/", "layout");
  return { id };
}

export async function removePageImageAction(formData: FormData): Promise<void> {
  const user = await assertPageAdmin();
  await db.studioImage.deleteMany({ where: { id: String(formData.get("id") ?? ""), studioId: user.studioId } });
  revalidateSettings();
  revalidatePath("/", "layout");
}
