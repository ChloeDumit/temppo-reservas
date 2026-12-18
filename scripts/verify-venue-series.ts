/**
 * Standing bookings and the club's reminders.
 * Run with: npx tsx scripts/verify-venue-series.ts
 *
 * A "turno fijo" has to book the same court every week without ever forcing
 * over a week someone else has, keep itself topped up without writing a week
 * twice, and stop cleanly from any week on. A reminder goes out once.
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const req = createRequire(import.meta.url);
const so = req.resolve("server-only");
req.cache[so] = { id: so, filename: so, loaded: true, exports: {} } as never;

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(
    `${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`,
  );
  ok ? passed++ : failed++;
}

const TZ = "America/Montevideo";
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const DAY = 86_400_000;

async function main() {
  const { rentSpace } = await import("../src/lib/venues/book");
  const { createSeries, extendSeries, endSeriesFrom, SERIES_HORIZON_DAYS } = await import("../src/lib/venues/series");
  const { sendRentalReminders } = await import("../src/lib/venues/notify");
  const { wallTimeToUtc, dateKeyInZone } = await import("../src/lib/dates");
  const { shiftDateKey } = await import("../src/lib/appointments/slots");
  const { rentalReminderText } = await import("../src/lib/venues/whatsapp-text");

  const studio = await db.studio.create({
    data: {
      name: "Turno Fijo Verify",
      slug: `fijo-${Date.now()}`,
      timezone: TZ,
      vertical: "VENUES",
      minNoticeMinutes: 0,
      slotStepMinutes: 30,
      bookingOpensDaysAhead: 14,
      holdMinutes: 15,
      reminderHoursBefore: 24,
    },
  });
  const court = await db.space.create({
    data: {
      studioId: studio.id,
      name: "Cancha 1",
      priceCentsPerHour: 100_000,
      durationsMin: [60, 90],
      hours: { create: ALL_DAYS.map((weekday) => ({ weekday, startMin: 8 * 60, endMin: 23 * 60 })) },
    },
  });

  const now = new Date();
  const first = shiftDateKey(dateKeyInZone(now, TZ), 2);
  const third = shiftDateKey(first, 14);

  // Someone already has the third week at that time.
  const taken = await rentSpace(studio, {
    spaceId: court.id,
    startsAt: wallTimeToUtc(third, "20:00", TZ),
    durationMin: 60,
    contactName: "Otro",
    source: "STAFF",
  });
  check("the third week is taken by someone else", taken.ok, true);

  console.log("\nA standing booking");
  const series = await createSeries(studio, {
    spaceId: court.id,
    firstDate: first,
    startMin: 20 * 60,
    durationMin: 90,
    contactName: "Los martes",
    contactPhone: "099123456",
    now,
  });
  check("is created", series.ok, true);
  check("skips the week someone else has", series.ok ? series.skipped : null, [third]);
  const weeks = Math.floor((SERIES_HORIZON_DAYS - 2) / 7) + 1;
  check("books every other week up to the horizon, past the public limit", series.ok ? series.booked : 0, weeks - 1);

  const seriesId = series.ok ? series.seriesId : "";
  const rentals = await db.rental.findMany({ where: { seriesId }, orderBy: { startsAt: "asc" } });
  check("every week is confirmed", [...new Set(rentals.map((r) => r.status))], ["CONFIRMED"]);
  check("at the same time", [...new Set(rentals.map((r) => r.startsAt.toLocaleTimeString("es", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })))], ["20:00"]);
  check("seven days apart", rentals.slice(1).every((r, i) => r.startsAt.getTime() - rentals[i].startsAt.getTime() >= 7 * DAY - 3_600_000), true);

  console.log("\nTopping up");
  check("nothing to add the same day", await extendSeries(studio, now), 0);
  const later = new Date(now.getTime() + 14 * DAY);
  const added = await extendSeries(studio, later);
  check("two weeks on, two more weeks are added", added, 2);
  check("and run again, none twice", await extendSeries(studio, later), 0);
  const all = await db.rental.findMany({ where: { seriesId } });
  check("no week is written twice", new Set(all.map((r) => r.startsAt.getTime())).size, all.length);

  console.log("\nEnding it");
  const sorted = all.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const fromHere = sorted[2];
  const cancelled = await endSeriesFrom(studio.id, fromHere.id);
  check("cancels this week and the following", cancelled, sorted.length - 2);
  const left = await db.rental.count({ where: { seriesId, status: "CONFIRMED" } });
  check("keeps the weeks before", left, 2);
  const after = await db.rentalSeries.findUnique({ where: { id: seriesId } });
  check("and stops topping up", after?.isActive, false);
  check("the cron adds nothing more", await extendSeries(studio, new Date(now.getTime() + 40 * DAY)), 0);
  check("another club cannot end it", await endSeriesFrom("someone-else", sorted[0].id), 0);

  console.log("\nA series nobody can have");
  const blockedDay = shiftDateKey(first, 1);
  await db.timeOff.create({
    data: {
      studioId: studio.id,
      spaceId: court.id,
      startsAt: wallTimeToUtc(blockedDay, "08:00", TZ),
      endsAt: wallTimeToUtc(blockedDay, "23:00", TZ),
    },
  });
  const nothing = await createSeries(studio, {
    spaceId: court.id,
    firstDate: blockedDay,
    startMin: 20 * 60,
    durationMin: 60,
    contactName: "Nadie",
    endsOn: blockedDay,
    now,
  });
  check("is refused", nothing.ok, false);
  check("and leaves no series behind", await db.rentalSeries.count({ where: { studioId: studio.id, contactName: "Nadie" } }), 0);

  console.log("\nReminders");
  // Tomorrow at ten, looked at from five in the morning.
  const tenAm = wallTimeToUtc(shiftDateKey(dateKeyInZone(now, TZ), 1), "10:00", TZ);
  const fiveAm = new Date(tenAm.getTime() - 5 * 3_600_000);
  const soon = await rentSpace(studio, {
    spaceId: court.id,
    startsAt: tenAm,
    durationMin: 60,
    contactName: "Rocío Pérez",
    source: "STAFF",
  });
  check("tomorrow morning is booked", soon.ok, true);
  const soonId = soon.ok ? soon.rentalId : "";
  await sendRentalReminders(studio, fiveAm);
  const marked = await db.rental.findUnique({ where: { id: soonId } });
  check("a booking within the window is marked as reminded", Boolean(marked?.remindersSentAt), true);
  const before = marked?.remindersSentAt?.getTime();
  await sendRentalReminders(studio, new Date(fiveAm.getTime() + 15 * 60_000));
  const again = await db.rental.findUnique({ where: { id: soonId } });
  check("and never reminded twice", again?.remindersSentAt?.getTime(), before);
  const farOff = await db.rental.findFirst({ where: { seriesId, status: "CONFIRMED" }, orderBy: { startsAt: "desc" } });
  check("a week away is left alone", farOff?.remindersSentAt ?? null, null);

  const text = rentalReminderText({ spaceName: "Cancha 1", startsAt: now }, { name: "Club", timezone: TZ, locale: "es" }, "Rocío Pérez");
  check("the counter's WhatsApp reminder uses the first name", text.startsWith("Hola Rocío, te recordamos"), true);
  check("in voseo", text.includes("podés"), true);

  await db.studio.deleteMany({ where: { id: studio.id } });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  await db.$disconnect();
  if (failed > 0) process.exitCode = 1;
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
