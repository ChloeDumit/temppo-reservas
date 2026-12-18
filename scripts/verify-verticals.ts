/**
 * One business, several products: what it offers, rows from before the list
 * existed, and a professional who teaches a class not being offered for an
 * appointment at the same hour — while a business without classes is offered
 * exactly what it was before. All of it behind the "mixed" feature flag.
 * Run with: npx tsx scripts/verify-verticals.ts
 */
import "dotenv/config";
import { createRequire } from "node:module";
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

const MIXED = "verify-verticals-mixto";
const SOLO = "verify-verticals-turnos";
const TZ = "America/Montevideo";

/** A weekday a few days out, as YYYY-MM-DD in Montevideo. */
function nextWeekdayKey() {
  const d = new Date(Date.now() + 3 * 86_400_000);
  while ([0, 6].includes(new Date(d.getTime() - 3 * 3_600_000).getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

async function main() {
  const { offers, studioVerticals, isMixed } = await import("../src/lib/verticals");
  const { availabilityQuery } = await import("../src/lib/appointments/availability");
  const { findSlots } = await import("../src/lib/appointments/slots");

  // ------------------------------------------------------------ offers()
  check("legacy row: offers its main product", offers({ vertical: "APPOINTMENTS", verticals: [] }, "APPOINTMENTS"), true);
  check("legacy row: nothing else", offers({ vertical: "APPOINTMENTS", verticals: [] }, "CLASSES"), false);
  check("legacy row: not mixed", isMixed({ vertical: "CLASSES", verticals: [] }), false);
  check("backfilled row: same as legacy", studioVerticals({ vertical: "VENUES", verticals: ["VENUES"] }), ["VENUES"]);
  check("mixed: offers both", [offers({ vertical: "CLASSES", verticals: ["CLASSES", "APPOINTMENTS"] }, "APPOINTMENTS"), offers({ vertical: "CLASSES", verticals: ["CLASSES", "APPOINTMENTS"] }, "VENUES")], [true, false]);
  check("main product first, then a fixed order", studioVerticals({ vertical: "VENUES", verticals: ["CLASSES", "VENUES", "APPOINTMENTS"] }), ["VENUES", "APPOINTMENTS", "CLASSES"]);

  // ------------------------------------------------------------ migration backfill
  const empty = await db.studio.count({ where: { verticals: { isEmpty: true } } });
  const total = await db.studio.count();
  console.log(`  (info) ${total - empty} of ${total} studios carry their list; the rest read as their main product`);

  // ------------------------------------------------------------ a class blocks the professional
  await db.studio.deleteMany({ where: { slug: { in: [MIXED, SOLO] } } });
  const day = nextWeekdayKey();
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const tenAm = new Date(`${day}T13:00:00Z`); // 10:00 in Montevideo

  async function setUp(slug: string, withClass: boolean) {
    const studio = await db.studio.create({
      data: {
        name: slug,
        slug,
        vertical: "APPOINTMENTS",
        verticals: withClass ? ["APPOINTMENTS", "CLASSES"] : ["APPOINTMENTS"],
        timezone: TZ,
        minNoticeMinutes: 0,
        slotStepMinutes: 60,
      },
    });
    const pro = await db.user.create({
      data: { studioId: studio.id, name: "Sofía", email: `sofi@${slug}.uy`, role: "INSTRUCTOR", instructorProfile: { create: {} } },
      include: { instructorProfile: true },
    });
    await db.workingHours.create({ data: { studioId: studio.id, staffId: pro.id, weekday, startMin: 9 * 60, endMin: 12 * 60 } });
    const service = await db.service.create({ data: { studioId: studio.id, name: "Masaje", durationMin: 60, priceCents: 100_000 } });
    await db.serviceStaff.create({ data: { serviceId: service.id, staffId: pro.id } });
    if (withClass) {
      await db.classInstance.create({
        data: {
          studioId: studio.id,
          instructorId: pro.instructorProfile!.id,
          name: "Pilates",
          startsAt: tenAm,
          endsAt: new Date(tenAm.getTime() + 3_600_000),
          capacity: 8,
        },
      });
    }
    const found = await availabilityQuery(studio, { serviceId: service.id, fromDate: day, days: 1 });
    const [slots] = findSlots(found!.query);
    return slots.slots.map((s) => new Date(s.start.getTime() - 3 * 3_600_000).toISOString().slice(11, 16));
  }

  const { offersNow, isMixedNow } = await import("../src/lib/verticals-server");
  const before = await db.featureFlag.findUnique({ where: { key: "mixed" } });

  // Flag off (its default): a mixed business behaves as its main product alone.
  await db.featureFlag.deleteMany({ where: { key: "mixed" } });
  check("turnos only: every hour of her shift is offered", await setUp(SOLO, false), ["09:00", "10:00", "11:00"]);
  check("flag off: turnos + clases still offers every hour", await setUp(MIXED, true), ["09:00", "10:00", "11:00"]);
  const mixed = await db.studio.findUniqueOrThrow({ where: { slug: MIXED } });
  check("flag off: offers only its main product", [await offersNow(mixed, "APPOINTMENTS"), await offersNow(mixed, "CLASSES"), await isMixedNow(mixed)], [true, false, false]);

  // Chosen businesses: only the ones listed in extras.
  await db.featureFlag.create({ data: { key: "mixed", mode: "SOME" } });
  check("flag for chosen, not chosen: still its main product only", await offersNow(mixed, "CLASSES"), false);
  await db.studio.update({ where: { id: mixed.id }, data: { extras: { push: "mixed" } } });
  await db.studio.deleteMany({ where: { slug: MIXED } });
  await db.featureFlag.update({ where: { key: "mixed" }, data: { mode: "ALL" } });
  check("flag on: the hour she teaches is not offered", await setUp(MIXED, true), ["09:00", "11:00"]);
  const on = await db.studio.findUniqueOrThrow({ where: { slug: MIXED } });
  check("flag on: offers both", [await offersNow(on, "CLASSES"), await offersNow(on, "VENUES"), await isMixedNow(on)], [true, false, true]);
  // Her class and her appointments are one time: each side refuses the other.
  const { oneClassClash, teachingAt } = await import("../src/lib/clashes");
  const { bookAppointment } = await import("../src/lib/appointments/book");
  const pro = await db.user.findFirstOrThrow({ where: { studioId: on.id, role: "INSTRUCTOR" }, include: { instructorProfile: true } });
  const svc0 = await db.service.findFirstOrThrow({ where: { studioId: on.id } });
  const client0 = await db.user.create({ data: { studioId: on.id, name: "Ana", role: "STUDENT", studentProfile: { create: {} } }, include: { studentProfile: true } });
  const staffBooks = (startsAt: Date) =>
    bookAppointment({ studio: on, clientId: client0.studentProfile!.id, serviceId: svc0.id, staffId: pro.id, locationId: null, startsAt, source: "STAFF", collectDeposit: false, allowBlocked: true });
  check("flag on: staff can't book her at the hour she teaches, even forcing", (await staffBooks(tenAm)).ok ? "booked" : "refused", "refused");
  check("flag on: the refusal says it's her class", ((await staffBooks(tenAm)) as { code?: string }).code, "CLASS_TIME");
  check("flag on: teachingAt names the class", (await teachingAt(on.id, pro.id, tenAm, new Date(tenAm.getTime() + 1_800_000)))?.name ?? null, "Pilates");
  const elevenAm = new Date(tenAm.getTime() + 3_600_000);
  check("flag on: right after the class she can be booked", (await staffBooks(elevenAm)).ok, true);
  check("flag on: a new class on that appointment is refused", Boolean(await oneClassClash(on, pro.instructorProfile!.id, elevenAm, new Date(elevenAm.getTime() + 3_600_000))), true);
  check("flag on: a class without a teacher is never refused", Boolean(await oneClassClash(on, null, elevenAm, new Date(elevenAm.getTime() + 3_600_000))), false);
  const { templateClash } = await import("../src/lib/clashes");
  const weekly = (startTime: string) => ({
    weekdays: [new Date(tenAm.getTime() - 3 * 3_600_000).getUTCDay()],
    startTime,
    startDate: new Date(`${day}T00:00:00Z`),
    endDate: null,
    durationMins: 60,
    instructorId: pro.instructorProfile!.id,
  });
  check("flag on: a weekly class on her appointment is refused", (await templateClash(on, weekly("11:00"), new Date(`${day}T03:00:00Z`)))?.count ?? 0, 1);
  check("flag on: the same weekly class an hour later is fine", await templateClash(on, weekly("12:00"), new Date(`${day}T03:00:00Z`)), null);
  await db.featureFlag.update({ where: { key: "mixed" }, data: { mode: "OFF" } });
  check("flag off: nothing is refused", [Boolean(await oneClassClash(on, pro.instructorProfile!.id, elevenAm, new Date(elevenAm.getTime() + 3_600_000))), await teachingAt(on.id, pro.id, tenAm, elevenAm)], [false, null]);

  // The attendance card counts a visit to either side, with the flag on.
  const { syncLoyalty } = await import("../src/lib/loyalty");
  const past = new Date(Date.now() - 2 * 86_400_000);
  await db.loyaltyProgram.create({ data: { studioId: on.id, stampsNeeded: 99, countsFrom: new Date(past.getTime() - 86_400_000) } });
  await db.appointment.create({
    data: {
      studioId: on.id, staffId: pro.id, clientId: client0.studentProfile!.id, serviceId: svc0.id, serviceName: "Masaje", status: "COMPLETED",
      startsAt: past, endsAt: new Date(past.getTime() + 3_600_000), blockedUntil: new Date(past.getTime() + 3_600_000),
      priceCents: 100_000, manageTokenHash: `verify-verticals-past-${Date.now()}`,
    },
  });
  const pastClass = await db.classInstance.create({
    data: { studioId: on.id, name: "Pilates", startsAt: new Date(past.getTime() + 7_200_000), endsAt: new Date(past.getTime() + 10_800_000), capacity: 8 },
  });
  await db.booking.create({ data: { studioId: on.id, studentId: client0.studentProfile!.id, classInstanceId: pastClass.id, status: "ATTENDED", checkInToken: `verify-verticals-${Date.now()}` } });
  await db.featureFlag.update({ where: { key: "mixed" }, data: { mode: "ALL" } });
  check("flag on: a turno and a clase are two visits", (await syncLoyalty(on.id, client0.studentProfile!.id))?.visits, 2);
  await db.featureFlag.update({ where: { key: "mixed" }, data: { mode: "OFF" } });
  check("flag off: only the main product counts", (await syncLoyalty(on.id, client0.studentProfile!.id))?.visits, 1);

  await db.featureFlag.update({ where: { key: "mixed" }, data: { mode: "SOME" } });
  await db.studio.update({ where: { id: on.id }, data: { extras: ["mixed"] } });
  check("flag for chosen, chosen: offers both", await offersNow({ ...on, extras: ["mixed"] }, "CLASSES"), true);

  // ------------------------------------------------------------ menu
  const { navFor } = await import("../src/components/app/nav-items");
  const hrefs = (items: { href: string }[]) => items.map((i) => i.href);
  check("one product: the menu is its own, untouched", hrefs(navFor("OWNER", "APPOINTMENTS", [])), hrefs(navFor("OWNER", "APPOINTMENTS")));
  const mixedNav = navFor("OWNER", "APPOINTMENTS", ["CLASSES"]);
  check("mixed: shared sections appear once", hrefs(mixedNav).filter((h) => h === "/payments" || h === "/settings").length, 2);
  check("mixed: the class timetable is under Clases, with a name of its own", mixedNav.find((i) => i.href === "/schedule"), { href: "/schedule", label: "classSchedule", icon: "calendar", group: "CLASSES" });
  check("mixed: one list of people (Clientes), not Alumnos too", hrefs(mixedNav).includes("/students"), false);
  check("mixed client: classes and appointments both", hrefs(navFor("STUDENT", "CLASSES", ["APPOINTMENTS"])), ["/my", "/book", "/buy", "/appointments"]);

  // ------------------------------------------------------------ coupons in a business with both
  const { checkCoupon, NO_TARGET } = await import("../src/lib/coupons");
  const owner = await db.studio.findUniqueOrThrow({ where: { slug: MIXED } });
  const svc = await db.service.findFirstOrThrow({ where: { studioId: owner.id } });
  await db.coupon.create({ data: { studioId: owner.id, code: "SOLOMASAJE", percentOff: 10, serviceIds: [svc.id], packIds: [NO_TARGET] } });
  check("a coupon for one service works on it", "coupon" in (await checkCoupon(owner.id, "solomasaje", { serviceId: svc.id })), true);
  check("…and not on a pack", await checkCoupon(owner.id, "solomasaje", { packId: "any-pack" }), { problem: "notForThis" });

  await db.featureFlag.deleteMany({ where: { key: "mixed" } });
  if (before) await db.featureFlag.create({ data: before });

  await db.studio.deleteMany({ where: { slug: { in: [MIXED, SOLO] } } });
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
