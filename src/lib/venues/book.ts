import "server-only";
import { db } from "@/lib/db";
import { dateKeyInZone, minutesIntoDayInZone, weekdayInZone } from "@/lib/dates";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { isSlotOpen, pickStaff } from "@/lib/appointments/slots";
import { depositFor } from "@/lib/appointments/deposit";
import { courtTaken, venueAvailabilityQuery, liveRentalFilter, type VenueStudio } from "./availability";
import { rentalPriceCents } from "./pricing";

const MINUTE = 60_000;

export type VenueBookingStudio = VenueStudio & {
  holdMinutes: number;
};

export type RentOptions = {
  /** The space asked for. Omit online for "cualquier cancha libre". */
  spaceId?: string | null;
  /** What they asked for, when they did not ask for a particular one. */
  kind?: string | null;
  startsAt: Date;
  durationMin: number;
  /** Who it is for. A club takes walk-ins with no account at all. */
  clientId?: string | null;
  contactName: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  notes?: string | null;
  source?: "STAFF" | "ONLINE";
  /**
   * Staff may place a booking on a closed court; the public page may not.
   * Never on top of another booking, whoever asks.
   */
  allowBlocked?: boolean;
  /**
   * Hold the court while the client pays the seña, instead of confirming it
   * outright. Online bookings do; a booking taken at the counter is settled
   * face to face, so it is confirmed and the money is a separate matter.
   */
  collectDeposit?: boolean;
  /** One week of a standing booking (RentalSeries). */
  seriesId?: string | null;
  /** An open match: others can join until playersTotal is reached. */
  open?: { playersTotal: number; playersBooked: number; level?: string | null } | null;
  now?: Date;
};

export type RentResult =
  | {
      ok: true;
      rentalId: string;
      spaceId: string;
      spaceName: string;
      priceCents: number;
      /** Zero when the club asks for nothing up front. */
      depositCents: number;
      /** True while the court is only held, not confirmed. */
      pending: boolean;
      /** The plaintext half of the manage link. Shown once, never stored. */
      manageToken: string;
    }
  | { ok: false; code: "NOT_FOUND" | "UNAVAILABLE" | "BAD_DURATION" | "CLOSED" };

/**
 * Lets one space for one slot.
 *
 * The shape is the appointments booking's, deliberately: find what is free
 * inside the transaction, pick, insert. Checking availability outside the
 * transaction and trusting it inside is how two people end up on the same
 * court at eight on a Friday — the only moment it actually matters.
 */
export async function rentSpace(
  studio: VenueBookingStudio,
  opts: RentOptions,
): Promise<RentResult> {
  const now = opts.now ?? new Date();
  const online = (opts.source ?? "STAFF") === "ONLINE";
  const manageToken = generateToken();

  /*
    The minimum notice is a rule for the public page: it stops an online
    booking landing on a club with no warning. It is not a rule for the
    counter, where someone is standing there asking for the next hour — so a
    staff booking sees the courts as they actually are.
  */
  /*
    Nor is how far ahead the page opens: a standing booking is written weeks
    ahead, and the counter may take next month's tournament today.
  */
  const asSeenBy = online ? studio : { ...studio, minNoticeMinutes: 0, bookingOpensDaysAhead: 400 };

  return db.$transaction(async (tx) => {
    const found = await venueAvailabilityQuery(
      asSeenBy,
      {
        spaceIds: opts.spaceId ? [opts.spaceId] : undefined,
        kind: opts.spaceId ? null : opts.kind,
        durationMin: opts.durationMin,
        fromDate: dateKeyInZone(opts.startsAt, studio.timezone),
        days: 1,
        now,
      },
      tx,
    );
    // No space offers this length — a 90-minute hall that only does half-days.
    if (!found) return { ok: false, code: "BAD_DURATION" } as const;

    const { query, spaces } = found;

    /*
      Staff booking a named court may place it anywhere the court is open,
      including over a block they have decided to override. The public page
      gets only what the engine says is free.
    */
    const free = spaces.map((s) => s.id).filter((id) => isSlotOpen(query, id, opts.startsAt));
    let spaceId = opts.spaceId ?? null;

    if (!spaceId) {
      if (!free.length) return { ok: false, code: "UNAVAILABLE" } as const;

      /*
        "Cualquiera" means the cheapest court free at that hour, not merely a
        free one. The booking page quotes a price beside every time, and with
        an indoor court in the mix the quote and the charge would otherwise
        depend on which court happened to be listed first — a club does not
        get to surprise someone by fifty pesos at the moment they confirm.

        Ties go to the least-booked court, which spreads the wear and leaves a
        run of adjacent courts free for a group that wants to play together.
      */
      const load = await tx.rental.groupBy({
        by: ["spaceId"],
        where: {
          studioId: studio.id,
          spaceId: { in: free },
          startsAt: { gte: new Date(opts.startsAt.getTime() - 12 * 60 * MINUTE) },
          endsAt: { lte: new Date(opts.startsAt.getTime() + 12 * 60 * MINUTE) },
          ...liveRentalFilter(now),
        },
        _count: true,
      });
      const byLoad = Object.fromEntries(load.map((l) => [l.spaceId, l._count]));

      const weekday = weekdayInZone(opts.startsAt, studio.timezone);
      const minute = minutesIntoDayInZone(opts.startsAt, studio.timezone);
      const quote = (id: string) => {
        const space = spaces.find((s) => s.id === id)!;
        return rentalPriceCents(space, weekday, minute, opts.durationMin);
      };

      const cheapest = Math.min(...free.map(quote));
      spaceId = pickStaff(free.filter((id) => quote(id) === cheapest), byLoad);
    } else if (online && !free.includes(spaceId)) {
      return { ok: false, code: "UNAVAILABLE" } as const;
    } else if (!online) {
      const endsAt = new Date(opts.startsAt.getTime() + opts.durationMin * MINUTE);
      if (await courtTaken({ spaceId, startsAt: opts.startsAt, endsAt, now }, tx)) {
        return { ok: false, code: "UNAVAILABLE" } as const;
      }
      /*
        Nobody has it, so what is left is whether it is open. The counter is
        not held to the page's rules here: someone walks in at ten past eight
        for the eight o'clock court, and that is a booking, not a mistake.
      */
      const counter = { ...query, stepMin: 5, fixedStartsMin: [], now: opts.startsAt < now ? opts.startsAt : now };
      if (!opts.allowBlocked && !isSlotOpen(counter, spaceId, opts.startsAt)) {
        return { ok: false, code: "CLOSED" } as const;
      }
    }

    const space = spaces.find((s) => s.id === spaceId);
    if (!space) return { ok: false, code: "NOT_FOUND" } as const;

    const endsAt = new Date(opts.startsAt.getTime() + opts.durationMin * MINUTE);

    // Priced from the same rows the slot came from, in studio local time.
    const priceCents = rentalPriceCents(
      space,
      weekdayInZone(opts.startsAt, studio.timezone),
      minutesIntoDayInZone(opts.startsAt, studio.timezone),
      opts.durationMin,
    );

    /*
      A held court is as unavailable as a booked one until the hold lapses —
      see liveRentalFilter — so the seña buys the club a real reservation
      rather than a promise, and the cron hands it back if nobody pays.
    */
    const depositCents = opts.collectDeposit
      ? depositFor(space.depositType, space.depositValue, priceCents)
      : 0;
    const pending = depositCents > 0;

    const rental = await tx.rental.create({
      data: {
        studioId: studio.id,
        spaceId: space.id,
        spaceName: space.name,
        clientId: opts.clientId ?? null,
        contactName: opts.contactName,
        contactPhone: opts.contactPhone || null,
        contactEmail: opts.contactEmail || null,
        startsAt: opts.startsAt,
        endsAt,
        blockedUntil: new Date(endsAt.getTime() + space.bufferAfterMin * MINUTE),
        status: pending ? "PENDING_PAYMENT" : "CONFIRMED",
        source: opts.source ?? "STAFF",
        priceCents,
        depositCents,
        depositStatus: pending ? "PENDING" : "NONE",
        holdExpiresAt: pending ? new Date(now.getTime() + studio.holdMinutes * MINUTE) : null,
        manageTokenHash: hashToken(manageToken),
        notes: opts.notes || null,
        seriesId: opts.seriesId ?? null,
        playersTotal: opts.open?.playersTotal ?? null,
        playersBooked: opts.open?.playersBooked ?? 1,
        level: opts.open?.level || null,
      },
    });

    return {
      ok: true,
      rentalId: rental.id,
      spaceId: space.id,
      spaceName: space.name,
      priceCents,
      depositCents,
      pending,
      manageToken,
    } as const;
  });
}

/**
 * "No vino" pressed by mistake, or they turned up late after all. The court
 * was free meanwhile, so it only comes back if nobody took it. Null when
 * there was nothing to undo.
 */
export async function undoNoShow(studioId: string, rentalId: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const rental = await tx.rental.findFirst({ where: { id: rentalId, studioId, status: "NO_SHOW" } });
    if (!rental) return null;
    const taken = await courtTaken(
      { spaceId: rental.spaceId, startsAt: rental.startsAt, endsAt: rental.endsAt, now },
      tx,
    );
    if (taken) return { ok: false as const };
    const { count } = await tx.rental.updateMany({
      where: { id: rental.id, status: "NO_SHOW" },
      data: { status: "CONFIRMED" },
    });
    return count ? { ok: true as const } : null;
  });
}

/** Called off the manage link and from the agenda. */
export async function cancelRental(
  studioId: string,
  rentalId: string,
  reason?: string | null,
): Promise<boolean> {
  const rental = await db.rental.findFirst({
    where: { id: rentalId, studioId, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } },
  });
  if (!rental) return false;

  await db.rental.update({
    where: { id: rental.id },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason || null },
  });
  return true;
}

/** The booking behind a client's manage link. The token is never stored raw. */
export function findRentalByManageToken(token: string) {
  return db.rental.findUnique({
    where: { manageTokenHash: hashToken(token) },
    include: {
      studio: true,
      space: { select: { id: true, name: true, kind: true } },
      players: { where: { leftAt: null }, orderBy: { createdAt: "asc" } },
    },
  });
}
