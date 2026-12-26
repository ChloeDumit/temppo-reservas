/**
 * The counter on a busy evening: walk-ins, closures, a no-show pressed by
 * mistake, and collecting what is left of a court. Also a club that closes at
 * midnight, and the seña a club cannot collect.
 * Run with: npx tsx scripts/verify-venue-counter.ts
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const req = createRequire(import.meta.url);
const so = req.resolve("server-only");
req.cache[so] = { id: so, filename: so, loaded: true, exports: {} } as never;

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
  ok ? passed++ : failed++;
}

const TZ = "America/Montevideo";
const SLUG = "verify-venue-counter";
const DAY = "2027-03-10";

async function main() {
  const { rentSpace, undoNoShow } = await import("../src/lib/venues/book");
  const { chargeRental, undoCharge, balanceOf } = await import("../src/lib/venues/charges");
  const { approveRentalTransfer, submitRentalTransfer } = await import("../src/lib/venues/payments");
  const { depositGap } = await import("../src/lib/venues/deposit-setup");
  const { createSeries } = await import("../src/lib/venues/series");
  const { wallTimeToUtc } = await import("../src/lib/dates");

  await db.studio.deleteMany({ where: { slug: SLUG } });
  const studio = await db.studio.create({
    data: { name: "Club Verify", slug: SLUG, timezone: TZ, vertical: "VENUES", minNoticeMinutes: 60, slotStepMinutes: 30 },
  });
  const court = await db.space.create({
    data: {
      studioId: studio.id, name: "Cancha 1", priceCentsPerHour: 100_000, durationsMin: [60, 90],
      depositType: "PERCENT", depositValue: 30,
      // Until midnight.
      hours: { create: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMin: 480, endMin: 1440 })) },
    },
  });
  const at = (time: string) => wallTimeToUtc(DAY, time, TZ);
  const now = at("19:10");
  const take = async (time: string, extra: Partial<Parameters<typeof rentSpace>[1]> = {}) => {
    const r = await rentSpace(studio, { spaceId: court.id, startsAt: at(time), durationMin: 60, contactName: "Ana", now, ...extra });
    return r.ok ? r.rentalId : r.code;
  };
  const row = (id: string) => db.rental.findUniqueOrThrow({ where: { id }, include: { charges: true } });

  try {
    console.log("\nBookings at the counter");
    const walkIn = await take("19:00");
    check("a turn already under way can be booked", (await row(walkIn)).status, "CONFIRMED");
    check("the page cannot do that", await take("19:00", { source: "ONLINE" }), "UNAVAILABLE");
    check("nobody goes on top of it", await take("19:30"), "UNAVAILABLE");
    check("not even insisting", await take("19:30", { allowBlocked: true }), "UNAVAILABLE");
    await db.timeOff.create({ data: { studioId: studio.id, startsAt: at("10:00"), endsAt: at("12:00"), reason: "Lluvia" } });
    const later = { now: at("07:00") };
    check("a closed court says it is closed, not taken", await take("10:00", later), "CLOSED");
    check("and staff may insist", (await row(await take("10:00", { ...later, allowBlocked: true }))).status, "CONFIRMED");

    console.log("\nClosing at midnight");
    const last = await take("23:00", { source: "ONLINE" });
    check("the last hour is sold online", (await row(last)).endsAt, at("24:00"));
    check("but not past midnight", await take("23:30"), "UNAVAILABLE");

    console.log("\nA no-show that was not");
    await db.rental.update({ where: { id: walkIn }, data: { status: "NO_SHOW" } });
    check("another club cannot undo it", await undoNoShow("otro", walkIn, now), null);
    check("undone", await undoNoShow(studio.id, walkIn, now), { ok: true });
    await db.rental.update({ where: { id: walkIn }, data: { status: "NO_SHOW" } });
    const instead = await take("19:00", { contactName: "Beto" });
    check("refused once someone else has the court", await undoNoShow(studio.id, walkIn, now), { ok: false });
    check("and stays as it was", (await row(walkIn)).status, "NO_SHOW");

    console.log("\nCollecting at the club");
    const charge = (rentalId: string, amountCents: number, studioId = studio.id) =>
      chargeRental({ studioId, rentalId, amountCents, method: "CASH", now });
    const code = async (r: ReturnType<typeof charge>) => {
      const x = await r;
      return x.ok ? "ok" : x.code;
    };
    check("another club cannot charge it", await code(charge(instead, 10_000, "otro")), "NOT_FOUND");
    const first = await charge(instead, 40_000);
    check("part of it", balanceOf(await row(instead)), 60_000);
    check("never more than what is left", await code(charge(instead, 60_001)), "TOO_MUCH");
    const twice = await Promise.all([code(charge(instead, 60_000)), code(charge(instead, 60_000))]);
    check("a double tap collects once", twice.sort(), ["TOO_MUCH", "ok"]);
    check("all paid", balanceOf(await row(instead)), 0);
    check("one can be taken back", first.ok && (await undoCharge({ studioId: studio.id, rentalId: instead, chargeId: first.chargeId })), true);
    check("and is owed again", balanceOf(await row(instead)), 40_000);

    console.log("\nWith a seña paid by transfer");
    const { findOrCreateClient } = await import("../src/lib/appointments/clients");
    const player = await findOrCreateClient(studio.id, { name: "Caro", phone: "099 111 222" });
    const owner = await db.user.create({ data: { studioId: studio.id, email: "o@verify-counter.uy", name: "Dueño", role: "OWNER", passwordHash: "x" } });
    // Held at a quarter past, from before the club moved to every 30 minutes.
    const held = await rentSpace(
      { ...studio, slotStepMinutes: 15 },
      { spaceId: court.id, startsAt: at("21:15"), durationMin: 60, contactName: "Caro", clientId: player.profile.id, source: "ONLINE", collectDeposit: true, now },
    );
    if (!held.ok) throw new Error(held.code);
    const payment = await submitRentalTransfer(held.rentalId, now);
    const muchLater = new Date(now.getTime() + 5 * 3_600_000);
    check("approved late, the court is still theirs", await approveRentalTransfer(payment!.id, owner.id, muchLater), "confirmed_late");
    check("the seña counts towards the total", balanceOf(await row(held.rentalId)), 70_000);
    await charge(held.rentalId, 70_000);
    const income = await db.transaction.aggregate({
      where: { studioId: studio.id, OR: [{ rentalId: held.rentalId }, { paymentId: payment!.id }] },
      _sum: { amountCents: true },
    });
    check("and the income is the price, once", income._sum.amountCents, 100_000);

    console.log("\nA standing booking that starts now");
    const series = await createSeries(studio, {
      spaceId: court.id, firstDate: "2027-03-11", startMin: 19 * 60, durationMin: 60, contactName: "Fijos",
      now: wallTimeToUtc("2027-03-11", "19:10", TZ),
    });
    const weeks = await db.rental.findMany({ where: { studioId: studio.id, contactName: "Fijos" }, orderBy: { startsAt: "asc" } });
    check("includes the one being played", weeks[0]?.startsAt, wallTimeToUtc("2027-03-11", "19:00", TZ));
    check("and reports as many as it booked", series.ok && series.booked, weeks.length);

    console.log("\nA club that sets its own times");
    const { venueAvailabilityQuery } = await import("../src/lib/venues/availability");
    const { findSlots } = await import("../src/lib/appointments/slots");
    const { dayAgenda } = await import("../src/lib/venues/agenda-data");
    // Every day 8 to 24 but Sunday, 9 to 20; turns only at the hours it lists.
    const second = await db.space.create({
      data: {
        studioId: studio.id, name: "Cancha 2", priceCentsPerHour: 100_000, durationsMin: [60, 90],
        hours: { create: [0, 1, 2, 3, 4, 5, 6].map((weekday) => (weekday ? { weekday, startMin: 480, endMin: 1440 } : { weekday, startMin: 540, endMin: 1200 })) },
      },
    });
    const own = await db.studio.update({ where: { id: studio.id }, data: { fixedStartTimes: [8 * 60, 10 * 60, 18 * 60, 19 * 60 + 30, 21 * 60] } });
    const offered = async (date: string) => {
      const found = await venueAvailabilityQuery(own, { spaceIds: [second.id], durationMin: 90, fromDate: date, days: 1, now });
      return findSlots(found!.query)[0].slots.map((s) => new Intl.DateTimeFormat("es-UY", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(s.start));
    };
    check("Saturday offers them all", await offered("2027-03-13"), ["08:00", "10:00", "18:00", "19:30", "21:00"]);
    check("Sunday only those that fit its hours", await offered("2027-03-14"), ["10:00", "18:00"]);
    const book = async (date: string, time: string, source: "ONLINE" | "STAFF") => {
      const r = await rentSpace(own, { spaceId: second.id, startsAt: wallTimeToUtc(date, time, TZ), durationMin: 90, contactName: "Eva", source, now });
      return r.ok ? "ok" : r.code;
    };
    check("the page cannot book in between", await book("2027-03-13", "18:30", "ONLINE"), "UNAVAILABLE");
    check("the counter can", await book("2027-03-13", "18:30", "STAFF"), "ok");
    check("but not outside Sunday's hours", await book("2027-03-14", "19:30", "STAFF"), "CLOSED");
    check("the last Sunday turn is sold", await book("2027-03-14", "18:00", "ONLINE"), "ok");
    await db.spaceHours.updateMany({ where: { space: { studioId: studio.id }, weekday: 0 }, data: { startMin: 600, endMin: 1080 } });
    const sunday = await dayAgenda(own, "2027-03-14");
    check("hours cut back later still show that booking", [sunday.fromMin, sunday.toMin], [600, 1170]);
    const heldOnce = await rentSpace({ ...own, fixedStartTimes: [] }, { spaceId: court.id, startsAt: wallTimeToUtc("2027-03-13", "15:15", TZ), durationMin: 60, contactName: "Caro", clientId: player.profile.id, source: "STAFF", collectDeposit: true, now });
    if (!heldOnce.ok) throw new Error(heldOnce.code);
    const latePayment = await submitRentalTransfer(heldOnce.rentalId, now);
    check("a seña approved late survives new start times", await approveRentalTransfer(latePayment!.id, owner.id, muchLater), "confirmed_late");

    console.log("\nA seña nobody can pay");
    const gap = async (data: object) => depositGap(await db.studio.update({ where: { id: studio.id }, data }));
    check("no WhatsApp, no Mercado Pago", await gap({}), "noWhatsapp");
    check("transfers switched off", await gap({ acceptTransfer: false }), "noMethod");
    check("WhatsApp but no account", await gap({ acceptTransfer: true, whatsappNumber: "099 555 666" }), "noAccount");
    check("all set", await gap({ transferInstructions: "Cuenta 1" }), null);
    await db.space.updateMany({ where: { studioId: studio.id }, data: { depositType: "NONE" } });
    check("nothing to say when no seña is asked", await gap({ transferInstructions: null, whatsappNumber: null }), null);
  } finally {
    await db.studio.deleteMany({ where: { slug: SLUG } });
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
