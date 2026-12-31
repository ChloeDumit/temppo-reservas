"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { depositMethods } from "@/lib/appointments/methods";
import { appUrlFor } from "@/lib/brand/url";
import { localePath } from "@/i18n/routing";
import { availabilityQuery } from "@/lib/appointments/availability";
import { findSlots } from "@/lib/appointments/slots";
import { bookAppointment } from "@/lib/appointments/book";
import { findOrCreateClient } from "@/lib/appointments/clients";
import { bookedWithFor, rememberBooking } from "@/lib/appointments/client-link";
import { startDepositCheckout, submitDepositTransfer } from "@/lib/appointments/payments";
import { manageUrlFor, notifyBooked } from "@/lib/appointments/notify";
import { bookingLocation } from "@/lib/locations";
import { checkCoupon, couponProblemText } from "@/lib/coupons";

async function bookableStudio(slug: string) {
  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio || studio.vertical !== "APPOINTMENTS" || studio.suspendedAt) return null;
  return studio;
}

const slotsSchema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().min(1),
  addOnIds: z.array(z.string()).max(10).default([]),
  staffId: z.string().nullable(),
  locationId: z.string().nullable().optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  days: z.number().int().min(1).max(21),
});

export type DayOption = { date: string; slots: { start: string; staffIds: string[] }[] };

/** Open times for a service, a fortnight or so at a time. */
export async function getSlotsAction(input: z.input<typeof slotsSchema>): Promise<DayOption[]> {
  const parsed = slotsSchema.safeParse(input);
  if (!parsed.success) return [];
  const studio = await bookableStudio(parsed.data.slug);
  if (!studio) return [];

  // Without one — rescheduling a booking made before there were several —
  // every shift counts.
  const locationId = parsed.data.locationId ? await bookingLocation(studio.id, parsed.data.locationId) : null;
  if (locationId === undefined) return [];

  const found = await availabilityQuery(studio, { ...parsed.data, locationId });
  if (!found) return [];
  return findSlots(found.query).map((d) => ({
    date: d.date,
    slots: d.slots.map((s) => ({ start: s.start.toISOString(), staffIds: s.staffIds })),
  }));
}

/** Whether a discount code applies to this service, for the booking page to show the new price. */
export async function checkCouponAction(input: { slug: string; code: string; serviceId: string }): Promise<
  { ok: true; code: string; percentOff: number } | { ok: false; error: string }
> {
  const studio = await bookableStudio(String(input.slug ?? ""));
  if (!studio) return { ok: false, error: couponProblemText("notFound", false) };
  const result = await checkCoupon(studio.id, String(input.code ?? "").slice(0, 40), { serviceId: String(input.serviceId ?? "") });
  if ("problem" in result) return { ok: false, error: couponProblemText(result.problem, studio.locale === "en") };
  return { ok: true, code: result.coupon.code, percentOff: result.coupon.percentOff };
}

const bookSchema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().min(1),
  staffId: z.string().optional(),
  locationId: z.string().optional(),
  coupon: z.string().trim().max(40).optional(),
  startsAt: z.string().datetime(),
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .min(6)
    .max(30)
    .refine((p) => p.replace(/\D/g, "").length >= 7),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email()]).optional(),
  notes: z.string().trim().max(300).optional(),
  pay: z.enum(["mp", "transfer", ""]).optional(),
});

export type BookState = { error?: string } | null;

/**
 * The public booking. No account: name and phone are the identity. With a
 * deposit due she goes straight to Mercado Pago, or to her booking page with
 * the transfer details; otherwise straight to her confirmed booking.
 */
export async function bookPublicAction(_prev: BookState, formData: FormData): Promise<BookState> {
  // Honeypot: real people leave this empty.
  if (String(formData.get("website") ?? "").trim() !== "") return { error: "generic" };

  const parsed = bookSchema.safeParse({
    ...Object.fromEntries(formData),
    addOnIds: undefined,
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "phone" ? "phone" : field === "email" ? "email" : field === "name" ? "name" : "generic" };
  }
  const v = parsed.data;
  const addOnIds = formData.getAll("addOnIds").map(String).slice(0, 10);

  const studio = await bookableStudio(v.slug);
  if (!studio) return { error: "generic" };
  const locationId = await bookingLocation(studio.id, v.locationId);
  if (locationId === undefined) return { error: "location" };

  // Checked again: a code can lapse between typing it and booking.
  let coupon: { code: string; percentOff: number } | null = null;
  if (v.coupon) {
    const checked = await checkCoupon(studio.id, v.coupon, { serviceId: v.serviceId });
    if ("problem" in checked) return { error: "coupon" };
    coupon = checked.coupon;
  }

  // Which ways to pay exist decides whether a deposit can be asked for at all.
  const { mp: canMp, transfer: canTransfer } = depositMethods(studio);
  const pay = v.pay === "mp" && canMp ? "mp" : v.pay === "transfer" && canTransfer ? "transfer" : null;
  if (pay === "mp" && !v.email) return { error: "emailForMp" };

  const { profile } = await findOrCreateClient(studio.id, { name: v.name, phone: v.phone, email: v.email || null });

  // A light brake on someone filling a calendar with unpaid holds.
  const holding = await db.appointment.count({
    where: { clientId: profile.id, status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } },
  });
  if (holding >= 2) return { error: "tooManyHolds" };

  const bookedWithId = await bookedWithFor(studio.id, profile.id);
  const result = await bookAppointment({
    studio,
    clientId: profile.id,
    serviceId: v.serviceId,
    addOnIds,
    staffId: v.staffId || null,
    locationId,
    coupon,
    startsAt: new Date(v.startsAt),
    source: "CLIENT_PUBLIC",
    collectDeposit: canMp || canTransfer,
    clientNotes: v.notes,
    bookedWithId,
  });
  if (!result.ok) return { error: result.code };
  await rememberBooking(studio.id, bookedWithId ?? result.appointmentId);

  await recordAudit({
    studioId: studio.id,
    actorLabel: v.name,
    action: "appointment.book_public",
    entityType: "Appointment",
    entityId: result.appointmentId,
    metadata: { serviceId: v.serviceId, depositCents: result.depositCents },
  });

  const manageUrl = manageUrlFor(studio, result.manageToken);

  if (result.pending && pay === "transfer") await submitDepositTransfer(result.appointmentId);
  await notifyBooked(result.appointmentId, result.manageToken, v.email || null);

  if (result.pending && pay === "mp" && v.email) {
    const base = appUrlFor(studio);
    const checkout = await startDepositCheckout({
      appointmentId: result.appointmentId,
      payerEmail: v.email,
      successUrl: `${manageUrl}?paid=1`,
      failureUrl: `${manageUrl}?paid=0`,
      notificationUrl: `${base}/api/payments/webhook`,
    }).catch((error) => {
      console.error("[book] checkout failed", error);
      return null;
    });
    if (checkout) redirect(checkout);
  }

  redirect(`${localePath(studio.locale, `/m/${result.manageToken}`)}?new=1`);
}
