/**
 * The attendance card: which visits count, a prize issued once when the card
 * fills, each kind of prize (a one-use coupon, a class on the pack, a gift to
 * hand over), and visits from before the rule left alone.
 * Run with: npx tsx scripts/verify-loyalty.ts
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const req = createRequire(import.meta.url);
const serverOnlyPath = req.resolve("server-only");
req.cache[serverOnlyPath] = { id: serverOnlyPath, filename: serverOnlyPath, loaded: true, exports: {} } as never;

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
  ok ? passed++ : failed++;
}

const BEAUTY = "verify-loyalty-turnos";
const CLASSES = "verify-loyalty-clases";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

async function main() {
  const { syncLoyalty, rewardLabel } = await import("../src/lib/loyalty");
  const { checkCoupon } = await import("../src/lib/coupons");

  const now = new Date();
  await db.studio.deleteMany({ where: { slug: { in: [BEAUTY, CLASSES] } } });

  // ------------------------------------------------------------ turnos
  const beauty = await db.studio.create({ data: { name: "Tarjeta Turnos", slug: BEAUTY, brand: "beauty", vertical: "APPOINTMENTS" } });
  const classes = await db.studio.create({ data: { name: "Tarjeta Clases", slug: CLASSES, vertical: "CLASSES" } });
  try {
    const owner = await db.user.create({ data: { studioId: beauty.id, email: "lu@loyalty.test", name: "Lu", role: "OWNER" } });
    const clientUser = await db.user.create({ data: { studioId: beauty.id, email: "martina@loyalty.test", name: "Martina", role: "STUDENT" } });
    const martina = await db.studentProfile.create({ data: { userId: clientUser.id } });

    const appt = (daysAgo: number, status: "COMPLETED" | "CONFIRMED" | "NO_SHOW" | "CANCELLED", couponCode?: string) => {
      const startsAt = new Date(now.getTime() - daysAgo * DAY);
      return db.appointment.create({
        data: {
          studioId: beauty.id,
          staffId: owner.id,
          clientId: martina.id,
          serviceName: "Semipermanente",
          startsAt,
          endsAt: new Date(startsAt.getTime() + HOUR),
          blockedUntil: new Date(startsAt.getTime() + HOUR),
          priceCents: 90_000,
          status,
          couponCode,
          manageTokenHash: randomUUID(),
        },
      });
    };

    console.log("\nSin tarjeta");
    check("nothing while the business has no rule", await syncLoyalty(beauty.id, martina.id, now), null);

    await db.loyaltyProgram.create({
      data: { studioId: beauty.id, stampsNeeded: 3, rewardKind: "DISCOUNT", percentOff: 20, countsFrom: new Date(now.getTime() - 30 * DAY) },
    });
    await appt(40, "COMPLETED"); // before the rule: does not count
    await appt(10, "COMPLETED");
    await appt(8, "COMPLETED");
    await appt(6, "NO_SHOW");
    await appt(5, "CANCELLED");
    await appt(-2, "CONFIRMED"); // still ahead

    console.log("\nQué cuenta");
    let card = await syncLoyalty(beauty.id, martina.id, now);
    check("two done since the rule; old, no-show, cancelled and future left out", [card?.visits, card?.stamps, card?.rewards.length], [2, 2, 0]);

    await appt(1, "CONFIRMED"); // confirmed and over: the business never marked it, it still counts
    card = await syncLoyalty(beauty.id, martina.id, now);
    check("the third fills the card: one prize, a fresh card", [card?.visits, card?.stamps, card?.rewards.length, card?.fresh.length], [3, 0, 1, 1]);
    const prize = card!.rewards[0];
    check("a 20% coupon, already in her hands", [prize.kind, prize.label, Boolean(prize.couponCode?.startsWith("PREMIO-")), Boolean(prize.deliveredAt)], [
      "DISCOUNT",
      "20% de descuento en tu próximo turno",
      true,
      true,
    ]);

    card = await syncLoyalty(beauty.id, martina.id, now);
    check("syncing again issues nothing new", [card?.rewards.length, card?.fresh.length], [1, 0]);

    const [a, b] = await Promise.all([syncLoyalty(beauty.id, martina.id, now), syncLoyalty(beauty.id, martina.id, now)]);
    check("two pages at once: still one prize", [a?.rewards.length, b?.rewards.length, await db.loyaltyReward.count({ where: { clientId: martina.id } })], [1, 1, 1]);

    console.log("\nEl cupón del premio");
    const code = prize.couponCode!;
    const before = await checkCoupon(beauty.id, code, {}, now);
    check("valid until she uses it", "coupon" in before ? before.coupon.percentOff : before.problem, 20);
    await appt(-5, "CONFIRMED", code);
    const after = await checkCoupon(beauty.id, code, {}, now);
    check("spent once used", "problem" in after ? after.problem : "still valid", "expired");

    // ------------------------------------------------------------ clases
    const teacher = await db.user.create({ data: { studioId: classes.id, email: "owner@loyalty-clases.test", name: "Ani", role: "OWNER" } });
    void teacher;
    const anaUser = await db.user.create({ data: { studioId: classes.id, email: "ana@loyalty-clases.test", name: "Ana", role: "STUDENT" } });
    const ana = await db.studentProfile.create({ data: { userId: anaUser.id } });
    const pack = await db.classPack.create({ data: { studioId: classes.id, name: "4 clases", credits: 4, priceCents: 120_000 } });
    const klass = async (daysAgo: number, status: "ATTENDED" | "BOOKED" | "NO_SHOW" | "LATE_CANCELLED", cancelled = false) => {
      const startsAt = new Date(now.getTime() - daysAgo * DAY);
      const instance = await db.classInstance.create({
        data: { studioId: classes.id, name: "Yoga", startsAt, endsAt: new Date(startsAt.getTime() + HOUR), capacity: 10, status: cancelled ? "CANCELLED" : "SCHEDULED" },
      });
      return db.booking.create({ data: { studioId: classes.id, classInstanceId: instance.id, studentId: ana.id, status } });
    };
    await db.loyaltyProgram.create({ data: { studioId: classes.id, stampsNeeded: 2, rewardKind: "CREDIT", countsFrom: new Date(now.getTime() - 60 * DAY) } });

    console.log("\nClases");
    await klass(9, "ATTENDED");
    await klass(8, "NO_SHOW");
    await klass(7, "LATE_CANCELLED");
    await klass(6, "BOOKED", true); // the studio cancelled the class
    card = await syncLoyalty(classes.id, ana.id, now);
    check("attended counts; no-show, late cancel and a cancelled class don't", [card?.visits, card?.stamps], [1, 1]);

    await klass(3, "BOOKED"); // run, attendance never taken
    card = await syncLoyalty(classes.id, ana.id, now);
    const credit = card!.rewards[0];
    const oneClass = await db.studentPack.findUnique({ where: { id: credit.studentPackId! } });
    check("no pack: a one-class pack of her own", [credit.kind, credit.label, oneClass?.creditsTotal, oneClass?.status], ["CREDIT", "1 clase de regalo", 1, "ACTIVE"]);

    await db.studentPack.update({ where: { id: oneClass!.id }, data: { status: "EXHAUSTED" } });
    const bought = await db.studentPack.create({
      data: { studioId: classes.id, studentId: ana.id, packId: pack.id, creditsTotal: 4, status: "ACTIVE", expiresAt: new Date(now.getTime() + 20 * DAY) },
    });
    await klass(2, "ATTENDED");
    await klass(1, "ATTENDED");
    card = await syncLoyalty(classes.id, ana.id, now);
    const onPack = await db.studentPack.findUnique({ where: { id: bought.id } });
    check("with a pack: the class goes onto it", [card?.rewards.length, card?.rewards[1].studentPackId === bought.id, onPack?.creditsTotal], [2, true, 5]);

    console.log("\nUn regalo");
    await db.loyaltyProgram.update({ where: { studioId: classes.id }, data: { rewardKind: "GIFT", giftText: "Una botella de agua" } });
    await klass(0.5, "ATTENDED");
    await klass(0.4, "ATTENDED");
    card = await syncLoyalty(classes.id, ana.id, now);
    const gift = card!.rewards[2];
    check("a gift waits to be handed over", [gift.kind, gift.label, gift.deliveredAt], ["GIFT", "Una botella de agua", null]);

    console.log("\nEl premio en palabras");
    check("a club's gift with no text", rewardLabel({ stampsNeeded: 8, rewardKind: "GIFT", percentOff: null, giftText: null }, "VENUES", "es"), "Un regalo");
    check("a pack discount, in English", rewardLabel({ stampsNeeded: 8, rewardKind: "DISCOUNT", percentOff: 15, giftText: null }, "CLASSES", "en"), "15% off your next pack");
  } finally {
    await db.studio.deleteMany({ where: { slug: { in: [BEAUTY, CLASSES] } } });
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  await db.$disconnect();
  if (failed) process.exit(1);
}

main().catch(async (error) => {
  console.error(error);
  await db.$disconnect();
  process.exit(1);
});
