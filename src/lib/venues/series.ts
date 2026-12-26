import "server-only";
import { db } from "@/lib/db";
import { dateKeyInZone, wallTimeToUtc } from "@/lib/dates";
import { shiftDateKey } from "@/lib/appointments/slots";
import { rentSpace, type VenueBookingStudio } from "./book";

/*
  Standing bookings ("turnos fijos"): one court, one weekday and time, every
  week. Each week is a real Rental, written a horizon ahead and topped up by
  the cron, so the agenda, the public page's availability and the reports
  need to know nothing about series: they see bookings.

  A week that cannot be had (a block for a tournament, a court someone booked
  first) is skipped and reported, never forced over what is there.
*/

/** How far ahead the weeks are written: about two months. */
export const SERIES_HORIZON_DAYS = 56;

function hhmm(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function weekdayOf(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The dates from `from` (inclusive) to `to` (inclusive) on `weekday`. */
function weeksBetween(from: string, to: string, weekday: number) {
  const out: string[] = [];
  let date = from;
  while (weekdayOf(date) !== weekday) date = shiftDateKey(date, 1);
  for (; date <= to; date = shiftDateKey(date, 7)) out.push(date);
  return out;
}

type Series = {
  id: string;
  studioId: string;
  spaceId: string;
  clientId: string | null;
  contactName: string;
  contactPhone: string | null;
  notes: string | null;
  weekday: number;
  startMin: number;
  durationMin: number;
  endsOn: string | null;
};

/** Books the given weeks of a series; returns the dates that could not be had. */
async function bookWeeks(studio: VenueBookingStudio, series: Series, dates: string[], now: Date) {
  const skipped: string[] = [];
  for (const date of dates) {
    const startsAt = wallTimeToUtc(date, hhmm(series.startMin), studio.timezone);
    // The first week may be the one being played right now.
    if (startsAt.getTime() + series.durationMin * 60_000 <= now.getTime()) continue;
    const result = await rentSpace(studio, {
      spaceId: series.spaceId,
      startsAt,
      durationMin: series.durationMin,
      clientId: series.clientId,
      contactName: series.contactName,
      contactPhone: series.contactPhone,
      notes: series.notes,
      source: "STAFF",
      seriesId: series.id,
      now,
    });
    if (!result.ok) skipped.push(date);
  }
  return skipped;
}

/**
 * Starts a standing booking from `firstDate` and books its weeks up to the
 * horizon. The first week is the one the counter tapped on.
 */
export async function createSeries(
  studio: VenueBookingStudio,
  opts: {
    spaceId: string;
    firstDate: string;
    startMin: number;
    durationMin: number;
    contactName: string;
    contactPhone?: string | null;
    notes?: string | null;
    clientId?: string | null;
    endsOn?: string | null;
    now?: Date;
  },
) {
  const now = opts.now ?? new Date();
  const horizon = dateKeyInZone(new Date(now.getTime() + SERIES_HORIZON_DAYS * 86_400_000), studio.timezone);
  const through = opts.endsOn && opts.endsOn < horizon ? opts.endsOn : horizon;

  const series = await db.rentalSeries.create({
    data: {
      studioId: studio.id,
      spaceId: opts.spaceId,
      clientId: opts.clientId ?? null,
      contactName: opts.contactName,
      contactPhone: opts.contactPhone || null,
      notes: opts.notes || null,
      weekday: weekdayOf(opts.firstDate),
      startMin: opts.startMin,
      durationMin: opts.durationMin,
      startsOn: opts.firstDate,
      endsOn: opts.endsOn || null,
      generatedThrough: through,
    },
  });

  const dates = weeksBetween(opts.firstDate, through, series.weekday);
  const skipped = await bookWeeks(studio, series, dates, now);
  const booked = dates.length - skipped.length;

  // Not even the first week could be had: nothing to keep.
  if (booked === 0) {
    await db.rentalSeries.delete({ where: { id: series.id } });
    return { ok: false as const, skipped };
  }
  return { ok: true as const, seriesId: series.id, booked, skipped };
}

/**
 * Keeps every live series booked a horizon ahead. Run by the cron; a week
 * already written is never written again, because generatedThrough moves on.
 */
export async function extendSeries(studio: VenueBookingStudio, now: Date) {
  const horizon = dateKeyInZone(new Date(now.getTime() + SERIES_HORIZON_DAYS * 86_400_000), studio.timezone);
  const live = await db.rentalSeries.findMany({
    where: { studioId: studio.id, isActive: true, generatedThrough: { lt: horizon } },
  });

  let booked = 0;
  for (const series of live) {
    const through = series.endsOn && series.endsOn < horizon ? series.endsOn : horizon;
    if (through <= series.generatedThrough) {
      if (series.endsOn && series.endsOn <= series.generatedThrough) {
        await db.rentalSeries.update({ where: { id: series.id }, data: { isActive: false } });
      }
      continue;
    }
    // Claimed first, so two cron runs at once cannot write the same week twice.
    const claimed = await db.rentalSeries.updateMany({
      where: { id: series.id, generatedThrough: series.generatedThrough },
      data: { generatedThrough: through },
    });
    if (claimed.count !== 1) continue;
    const dates = weeksBetween(shiftDateKey(series.generatedThrough, 1), through, series.weekday);
    const skipped = await bookWeeks(studio, series, dates, now);
    booked += dates.length - skipped.length;
  }
  return booked;
}

/**
 * Ends a standing booking from one of its weeks on: that week and every later
 * one are cancelled, and no more are written. Earlier weeks stay as history.
 */
export async function endSeriesFrom(studioId: string, rentalId: string) {
  const rental = await db.rental.findFirst({
    where: { id: rentalId, studioId, seriesId: { not: null } },
    include: { studio: { select: { timezone: true } } },
  });
  if (!rental?.seriesId) return 0;

  const lastKept = shiftDateKey(dateKeyInZone(rental.startsAt, rental.studio.timezone), -1);
  await db.rentalSeries.update({
    where: { id: rental.seriesId },
    data: { isActive: false, endsOn: lastKept },
  });
  const cancelled = await db.rental.updateMany({
    where: {
      seriesId: rental.seriesId,
      startsAt: { gte: rental.startsAt },
      status: { in: ["CONFIRMED", "PENDING_PAYMENT"] },
    },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "series_ended" },
  });
  return cancelled.count;
}
