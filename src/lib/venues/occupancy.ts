import "server-only";
import { db } from "@/lib/db";
import { wallTimeToUtc } from "@/lib/dates";
import { shiftDateKey } from "@/lib/appointments/slots";

/*
  A club's month in the terms it runs on: how full each court was, what it
  brought in, and when people actually play. Occupancy is booked hours over
  open hours, from the court's own opening hours for each day of the range;
  a closure for rain or a tournament still counts as open time, because the
  question a club asks is "how much of what I could sell did I sell".
*/

export type SpaceOccupancy = {
  id: string;
  name: string;
  bookings: number;
  bookedMin: number;
  openMin: number;
  /** 0 to 100, rounded. Null for a court with no opening hours in the range. */
  percent: number | null;
  incomeCents: number;
};

export type Occupancy = {
  spaces: SpaceOccupancy[];
  bookings: number;
  percent: number | null;
  incomeCents: number;
  noShow: number;
  cancelled: number;
  online: number;
  counter: number;
  standing: number;
  /** Starting hours by how many bookings start then, busiest first. */
  busiestHours: { hour: number; count: number }[];
};

function weekdayOf(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** From and to are local calendar days, both included. */
export async function occupancySummary(
  studio: { id: string; timezone: string },
  fromKey: string,
  toKey: string,
): Promise<Occupancy> {
  const start = wallTimeToUtc(fromKey, "00:00", studio.timezone);
  const end = wallTimeToUtc(shiftDateKey(toKey, 1), "00:00", studio.timezone);

  const [spaces, rentals] = await Promise.all([
    db.space.findMany({
      where: { studioId: studio.id, isActive: true },
      include: { hours: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    }),
    db.rental.findMany({
      where: { studioId: studio.id, startsAt: { gte: start, lt: end } },
      select: {
        spaceId: true,
        status: true,
        source: true,
        seriesId: true,
        startsAt: true,
        endsAt: true,
        priceCents: true,
      },
    }),
  ]);

  // How many of each weekday the range holds; capped so a typo'd year cannot spin.
  const weekdays = new Array(7).fill(0);
  for (let day = fromKey, n = 0; day <= toKey && n < 400; day = shiftDateKey(day, 1), n++) {
    weekdays[weekdayOf(day)]++;
  }

  // A court is "held" when it was confirmed or the player just did not come.
  const held = rentals.filter((r) => r.status === "CONFIRMED" || r.status === "NO_SHOW");
  const minutes = (r: { startsAt: Date; endsAt: Date }) => (r.endsAt.getTime() - r.startsAt.getTime()) / 60_000;

  const perSpace: SpaceOccupancy[] = spaces.map((s) => {
    const mine = held.filter((r) => r.spaceId === s.id);
    const openMin = s.hours.reduce((sum, h) => sum + (h.endMin - h.startMin) * weekdays[h.weekday], 0);
    const bookedMin = mine.reduce((sum, r) => sum + minutes(r), 0);
    return {
      id: s.id,
      name: s.name,
      bookings: mine.length,
      bookedMin,
      openMin,
      percent: openMin > 0 ? Math.min(100, Math.round((bookedMin / openMin) * 100)) : null,
      incomeCents: mine.reduce((sum, r) => sum + r.priceCents, 0),
    };
  });

  const totalOpen = perSpace.reduce((sum, s) => sum + s.openMin, 0);
  const totalBooked = perSpace.reduce((sum, s) => sum + s.bookedMin, 0);

  const hourFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: studio.timezone });
  const byHour = new Map<number, number>();
  for (const r of held) {
    const hour = Number(hourFmt.format(r.startsAt));
    byHour.set(hour, (byHour.get(hour) ?? 0) + 1);
  }

  return {
    spaces: perSpace,
    bookings: held.length,
    percent: totalOpen > 0 ? Math.min(100, Math.round((totalBooked / totalOpen) * 100)) : null,
    incomeCents: perSpace.reduce((sum, s) => sum + s.incomeCents, 0),
    noShow: rentals.filter((r) => r.status === "NO_SHOW").length,
    cancelled: rentals.filter((r) => r.status === "CANCELLED").length,
    online: held.filter((r) => r.source === "ONLINE").length,
    counter: held.filter((r) => r.source === "STAFF").length,
    standing: held.filter((r) => r.seriesId).length,
    busiestHours: [...byHour.entries()]
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => b.count - a.count || a.hour - b.hour)
      .slice(0, 5),
  };
}
