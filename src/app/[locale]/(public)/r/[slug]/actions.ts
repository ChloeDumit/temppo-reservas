"use server";

import { notifyMatchJoined, notifyRentalBooked } from "@/lib/venues/notify";
import { joinMatch, MATCH_LEVELS, MAX_PLAYERS } from "@/lib/venues/matches";
import { removeMatchAlert, saveMatchAlert, type MatchAlertInput, type SaveAlertResult } from "@/lib/venues/alerts";
import { db } from "@/lib/db";
import { dateKeyInZone } from "@/lib/dates";
import { findSlots } from "@/lib/appointments/slots";
import { venueAvailabilityQuery } from "@/lib/venues/availability";
import { rentalPriceCents } from "@/lib/venues/pricing";
import { rentSpace } from "@/lib/venues/book";
import { depositMethods } from "@/lib/appointments/methods";
import { findOrCreateClient } from "@/lib/appointments/clients";
import { weekdayInZone, minutesIntoDayInZone } from "@/lib/dates";

/** How many days of times the page asks for at once. */
const WINDOW_DAYS = 14;

async function openStudio(slug: string) {
  const studio = await db.studio.findUnique({ where: { slug } });
  if (!studio || studio.vertical !== "VENUES" || studio.suspendedAt) return null;
  return studio;
}

export type PublicSlot = {
  /** ISO instant. */
  start: string;
  /** Studio-local "HH:MM", so the page never formats a zone itself. */
  label: string;
  spaceIds: string[];
  priceCents: number;
};

export type PublicDay = { date: string; slots: PublicSlot[] };

/**
 * The times a client can take, for one length over the next fortnight.
 *
 * Priced here rather than on the page: the rate depends on the weekday and
 * the hour in the studio's zone, and the browser's zone is not the club's.
 */
export async function slotsAction(input: {
  slug: string;
  durationMin: number;
  spaceId?: string | null;
  kind?: string | null;
  fromDate?: string;
}): Promise<PublicDay[]> {
  const studio = await openStudio(input.slug);
  if (!studio) return [];

  const from = input.fromDate || dateKeyInZone(new Date(), studio.timezone);

  const found = await venueAvailabilityQuery(studio, {
    spaceIds: input.spaceId ? [input.spaceId] : undefined,
    kind: input.spaceId ? null : input.kind,
    durationMin: input.durationMin,
    fromDate: from,
    days: WINDOW_DAYS,
  });
  if (!found) return [];

  const priceOf = new Map(found.spaces.map((s) => [s.id, s]));

  return findSlots(found.query).map((day) => ({
    date: day.date,
    slots: day.slots.map((slot) => {
      const weekday = weekdayInZone(slot.start, studio.timezone);
      const minute = minutesIntoDayInZone(slot.start, studio.timezone);
      // The cheapest court free at this hour — the one "cualquiera" will
      // actually hand over, so the quote and the charge are the same number.
      const priceCents = Math.min(
        ...slot.staffIds.map((id) =>
          rentalPriceCents(priceOf.get(id)!, weekday, minute, input.durationMin),
        ),
      );
      return {
        start: slot.start.toISOString(),
        label: new Intl.DateTimeFormat("es-UY", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: studio.timezone,
        }).format(slot.start),
        spaceIds: slot.staffIds,
        priceCents,
      };
    }),
  }));
}

export type RentActionResult =
  | {
      ok: true;
      manageUrl: string;
      spaceName: string;
      priceCents: number;
      depositCents: number;
      /** The court is held, not confirmed, until the seña is paid. */
      pending: boolean;
      rentalId: string;
    }
  | { ok: false; error: "unavailable" | "generic" };

/**
 * Takes the booking.
 *
 * Everything the form sent is re-checked server-side: the slug, that the club
 * is open to the public, and — inside the transaction — that the court is
 * still free. A page left open for twenty minutes must not be able to
 * double-book on submit.
 */
export async function rentAction(input: {
  slug: string;
  startsAt: string;
  durationMin: number;
  spaceId?: string | null;
  kind?: string | null;
  name: string;
  phone?: string;
  email?: string;
  notes?: string;
  /** Open to others: how many play in all, and how many the organizer brings. */
  open?: { playersTotal: number; playersBooked: number; level?: string | null } | null;
}): Promise<RentActionResult> {
  const studio = await openStudio(input.slug);
  if (!studio) return { ok: false, error: "generic" };

  const name = input.name.trim();
  if (!name) return { ok: false, error: "generic" };

  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) return { ok: false, error: "generic" };

  /*
      A phone is the identity here, as it is for an appointment: nobody makes
      an account to book a court, but the same number next month is the same
      person, and the club ends up with a customer list rather than a pile of
      names. A seña needs one too — a payment belongs to a client.
    */
  const phone = input.phone?.trim() || "";
  // Required here and not only in the form: without it there is no client to
  // charge, and the booking would go through without its seña.
  if (phone.replace(/\D/g, "").length < 6) return { ok: false, error: "generic" };
  // Checked here, not trusted from the form: a match of one, or of fifty, is not a match.
  let open: { playersTotal: number; playersBooked: number; level: string | null } | null = null;
  if (input.open) {
    const total = Math.floor(Number(input.open.playersTotal));
    const booked = Math.floor(Number(input.open.playersBooked));
    if (!(total >= 2 && total <= MAX_PLAYERS && booked >= 1 && booked < total)) return { ok: false, error: "generic" };
    const level = MATCH_LEVELS.includes(input.open.level as never) ? input.open.level! : null;
    open = { playersTotal: total, playersBooked: booked, level };
  }

  const client = await findOrCreateClient(studio.id, { name, phone, email: input.email });

  // With no way to pay a seña, holding the court for one would only lose the
  // booking: it is confirmed straight away, as an appointment is.
  const methods = depositMethods(studio);

  const result = await rentSpace(studio, {
    spaceId: input.spaceId || null,
    kind: input.kind || null,
    clientId: client.profile.id,
    collectDeposit: methods.mp || methods.transfer,
    startsAt,
    durationMin: input.durationMin,
    contactName: name,
    contactPhone: phone,
    contactEmail: input.email?.trim() || null,
    notes: input.notes?.trim() || null,
    source: "ONLINE",
    open,
  });

  if (!result.ok) {
    return { ok: false, error: result.code === "UNAVAILABLE" ? "unavailable" : "generic" };
  }

  // The player's link and the club's heads-up. A failed send never undoes a booking.
  await notifyRentalBooked(result.rentalId, result.manageToken).catch((error) =>
    console.error("[rent] notify failed", error),
  );

  return {
    ok: true,
    spaceName: result.spaceName,
    priceCents: result.priceCents,
    depositCents: result.depositCents,
    pending: result.pending,
    // The one time the plaintext token is ever shown.
    manageUrl: `/m/${result.manageToken}`,
    rentalId: result.rentalId,
  };
}

export type JoinActionResult =
  | { ok: true; manageUrl: string; spotsLeft: number }
  | { ok: false; error: "full" | "gone" | "already" | "generic" };

/** Takes a place in someone's open match, from the club's page. */
export async function joinMatchAction(input: {
  slug: string;
  rentalId: string;
  name: string;
  phone: string;
}): Promise<JoinActionResult> {
  const studio = await openStudio(input.slug);
  if (!studio) return { ok: false, error: "generic" };

  const result = await joinMatch(studio.id, input.rentalId, { name: input.name, phone: input.phone });
  if (!result.ok) return result;

  await notifyMatchJoined(result.playerId, result.spotsLeft).catch((error) =>
    console.error("[match] notify failed", error),
  );
  return { ok: true, manageUrl: `/m/${result.token}`, spotsLeft: result.spotsLeft };
}

/** "Avisame cuando falte uno": keeps who to tell when a match needs players. */
export async function saveMatchAlertAction(slug: string, input: MatchAlertInput): Promise<SaveAlertResult> {
  const studio = await openStudio(slug);
  if (!studio) return { ok: false, error: "generic" };
  return saveMatchAlert(studio.id, input);
}

/** Stops the notices. The token is the only credential, as with a booking's link. */
export async function removeMatchAlertAction(token: string): Promise<void> {
  await removeMatchAlert(token);
}
