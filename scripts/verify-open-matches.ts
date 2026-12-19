/**
 * Open matches ("partidos abiertos").
 * Run with: npx tsx scripts/verify-open-matches.ts
 *
 * A booking opened to others has to list only while it can really be played,
 * take exactly as many players as there are places (even when two people
 * take the last one at once), and let a player drop out to free the place.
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

async function main() {
  const { rentSpace, cancelRental } = await import("../src/lib/venues/book");
  const m = await import("../src/lib/venues/matches");
  const { wallTimeToUtc, dateKeyInZone } = await import("../src/lib/dates");
  const { shiftDateKey } = await import("../src/lib/appointments/slots");

  console.log("\nHow many play");
  check("padel is four", m.defaultPlayers("Pádel"), 4);
  check("fútbol 5 is ten", m.defaultPlayers("Fútbol 5"), 10);
  check("futbol 7 is fourteen", m.defaultPlayers("futbol 7"), 14);
  check("tennis is four", m.defaultPlayers("Tenis"), 4);
  check("anything else uses its capacity", m.defaultPlayers("Quincho", 8), 8);
  check("or four", m.defaultPlayers(null), 4);
  check("a share rounds up to whole units", m.shareCents(100_000, 3), 33_400);

  const studio = await db.studio.create({
    data: {
      name: "Partidos Verify",
      slug: `partidos-${Date.now()}`,
      timezone: TZ,
      vertical: "VENUES",
      minNoticeMinutes: 0,
      slotStepMinutes: 30,
      bookingOpensDaysAhead: 30,
      holdMinutes: 15,
    },
  });
  const court = await db.space.create({
    data: {
      studioId: studio.id,
      name: "Cancha 1",
      kind: "Pádel",
      priceCentsPerHour: 120_000,
      durationsMin: [60, 90],
      hours: { create: ALL_DAYS.map((weekday) => ({ weekday, startMin: 8 * 60, endMin: 23 * 60 })) },
    },
  });
  const day = shiftDateKey(dateKeyInZone(new Date(), TZ), 2);

  console.log("\nAn open match");
  const booked = await rentSpace(studio, {
    spaceId: court.id,
    startsAt: wallTimeToUtc(day, "20:00", TZ),
    durationMin: 60,
    contactName: "Martín Pérez",
    contactPhone: "099 111 222",
    source: "ONLINE",
    open: { playersTotal: 4, playersBooked: 2, level: "intermediate" },
  });
  check("is booked like any court", booked.ok, true);
  const id = booked.ok ? booked.rentalId : "";
  let listed = await m.openMatches(studio.id);
  check("is listed on the club's page", listed.map((r) => r.id), [id]);
  check("with two places left", m.spotsLeft(listed[0]), 2);

  const a = await m.joinMatch(studio.id, id, { name: "Ana", phone: "098 333 444" });
  check("someone joins", a.ok && a.spotsLeft, 1);
  check("the organizer cannot join their own match", (await m.joinMatch(studio.id, id, { name: "Martín", phone: "099111222" })).ok, false);
  const twice = await m.joinMatch(studio.id, id, { name: "Ana", phone: "+598 98 333 444" });
  check("nor anyone twice with the same phone", !twice.ok && twice.error, "already");

  // Two people for the last place, at the same moment.
  const race = await Promise.all([
    m.joinMatch(studio.id, id, { name: "Bruno", phone: "097 555 666" }),
    m.joinMatch(studio.id, id, { name: "Caro", phone: "096 777 888" }),
  ]);
  check("of two at once for the last place, one gets in", race.filter((r) => r.ok).length, 1);
  check("and the other hears it is full", race.filter((r) => !r.ok).map((r) => !r.ok && r.error), ["full"]);
  check("the match has exactly four", await db.rentalPlayer.count({ where: { rentalId: id, leftAt: null } }) + 2, 4);
  listed = await m.openMatches(studio.id);
  check("a full match leaves the list", listed.length, 0);

  console.log("\nDropping out");
  const token = a.ok ? a.token : "";
  const found = await m.findPlayerByToken(token);
  check("the player's link finds their place", found?.name, "Ana");
  const left = await m.leaveMatch(token);
  check("they can drop out", Boolean(left), true);
  check("only once", await m.leaveMatch(token), null);
  listed = await m.openMatches(studio.id);
  check("and the place is free again", listed.length === 1 && m.spotsLeft(listed[0]), 1);

  console.log("\nWhat is not listed");
  const held = await rentSpace(studio, {
    spaceId: court.id,
    startsAt: wallTimeToUtc(day, "18:00", TZ),
    durationMin: 60,
    contactName: "Sin seña",
    contactPhone: "091 000 000",
    source: "ONLINE",
    open: { playersTotal: 4, playersBooked: 1 },
  });
  await db.rental.update({ where: { id: held.ok ? held.rentalId : "" }, data: { status: "PENDING_PAYMENT" } });
  const whole = await rentSpace(studio, {
    spaceId: court.id,
    startsAt: wallTimeToUtc(day, "10:00", TZ),
    durationMin: 60,
    contactName: "Cancha entera",
    source: "STAFF",
  });
  check("a whole-court booking stays private", whole.ok && (await db.rental.findUnique({ where: { id: whole.rentalId } }))?.playersTotal, null);
  listed = await m.openMatches(studio.id);
  check("a match whose seña is not in yet is not listed", listed.map((r) => r.contactName), ["Martín Pérez"]);
  check("nobody can join it either", (await m.joinMatch(studio.id, held.ok ? held.rentalId : "", { name: "X", phone: "095 000 111" })).ok, false);

  await cancelRental(studio.id, id, "client");
  check("a cancelled match leaves the list", (await m.openMatches(studio.id)).length, 0);
  const late = await m.joinMatch(studio.id, id, { name: "Dani", phone: "094 222 333" });
  check("and cannot be joined", !late.ok && late.error, "gone");
  check("another club cannot add players to it", (await m.joinMatch("otro", id, { name: "Z", phone: "093 444 555" })).ok, false);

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
