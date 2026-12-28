/**
 * Courses for an appointment business.
 * Run with: npx tsx scripts/verify-courses.ts
 *
 * A course session takes the teacher out of the chair, and her chair takes
 * her out of a course. Places are counted so two people cannot get the last
 * one; a place held for a seña nobody paid comes back; money arriving late
 * either keeps the place or is owed back, never both.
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
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
  ok ? passed++ : failed++;
}

const TZ = "America/Montevideo";
const MINUTE = 60_000;

async function main() {
  const { enroll, sessionClash, expireCourseHolds, placesTaken, openCourses, courseLimit, activeCourses } = await import("../src/lib/courses");
  const { coursesIncluded } = await import("../src/lib/brand/pricing");
  const { settleCourseDeposit, submitCourseTransfer, approveCourseTransfer } = await import("../src/lib/courses/payments");
  const { bookAppointment } = await import("../src/lib/appointments/book");
  const { availabilityQuery } = await import("../src/lib/appointments/availability");
  const { findSlots } = await import("../src/lib/appointments/slots");
  const { findOrCreateClient } = await import("../src/lib/appointments/clients");
  const { parsePaymentRef, paymentRef } = await import("../src/lib/payments/reference");
  const { wallTimeToUtc, dateKeyInZone, formatTime } = await import("../src/lib/dates");
  const { shiftDateKey } = await import("../src/lib/appointments/slots");

  console.log("\nWhat the extra costs");
  const { paidExtras, beautyMonthlyCents, beautyPriceCents } = await import("../src/lib/billing/beauty");
  check("on Independiente, Cursos is UYU 250 a month", paidExtras(["courses"], "ESSENTIAL"), [{ key: "courses", name: "Cursos", cents: 25000 }]);
  check("other extras are not charged", paidExtras(["seo", "page_styles"], "ESSENTIAL"), []);
  check("it adds to Independiente", beautyMonthlyCents("ESSENTIAL", false, ["courses"]) - beautyPriceCents("ESSENTIAL", false), 25000);
  check("Equipo and Salón include it: never charged on top", [
    beautyMonthlyCents("STUDIO", true, ["courses"]) - beautyPriceCents("STUDIO", true),
    beautyMonthlyCents("NETWORK", true, ["courses"]) - beautyPriceCents("NETWORK", true),
  ], [0, 0]);
  check("without it, the plan alone", beautyMonthlyCents("STUDIO", false, []), beautyPriceCents("STUDIO", false));

  console.log("\nWhat each plan includes");
  check("Equipo (and its trial) one at a time, Salón no limit, Independiente none", ["STUDIO", "TRIAL", "NETWORK", "ESSENTIAL"].map(coursesIncluded), [1, 1, null, 0]);
  check("Equipo counts courses; paying the extra lifts the limit", [courseLimit({ plan: "STUDIO", extras: [] }), courseLimit({ plan: "STUDIO", extras: ["courses"] })], [1, null]);
  check("Salón and a paid Independiente have no limit", [courseLimit({ plan: "NETWORK", extras: [] }), courseLimit({ plan: "ESSENTIAL", extras: ["courses"] })], [null, null]);

  console.log("\nPayment references");
  check("a course seña round-trips", parsePaymentRef(paymentRef("course", "e1")), { kind: "course", id: "e1" });

  await db.studio.deleteMany({ where: { slug: "verify-courses" } });
  const studio = await db.studio.create({
    data: {
      name: "Cursos Verify",
      slug: "verify-courses",
      brand: "beauty",
      vertical: "APPOINTMENTS",
      timezone: TZ,
      minNoticeMinutes: 0,
      slotStepMinutes: 30,
      bookingOpensDaysAhead: 60,
      holdMinutes: 15,
      // A transfer is a way to pay the seña: a WhatsApp number to send the receipt to.
      acceptMercadoPago: false,
      acceptTransfer: true,
      whatsappNumber: "+59899000000",
    },
  });
  const ana = await db.user.create({ data: { studioId: studio.id, email: "ana@courses.test", name: "Ana", role: "OWNER" } });
  await db.workingHours.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ studioId: studio.id, staffId: ana.id, weekday, startMin: 540, endMin: 1080 })),
  });
  const service = await db.service.create({
    data: { studioId: studio.id, name: "Maquillaje", durationMin: 60, priceCents: 100000, depositType: "NONE", depositValue: 0 },
  });

  const now = new Date();
  const day1 = shiftDateKey(dateKeyInZone(now, TZ), 10);
  const day2 = shiftDateKey(day1, 7);
  const at = (date: string, time: string) => wallTimeToUtc(date, time, TZ);
  const { profile: lucia } = await findOrCreateClient(studio.id, { name: "Lucía", phone: "099 111 222" });

  console.log("\nA course cannot land on her appointments");
  const booked = await bookAppointment({
    studio,
    clientId: lucia.id,
    serviceId: service.id,
    staffId: ana.id,
    startsAt: at(day1, "15:00"),
    source: "STAFF",
    collectDeposit: false,
  });
  check("an appointment is booked at 15:00", booked.ok, true);
  const clash = await sessionClash(studio.id, ana.id, [{ start: at(day1, "14:30"), end: at(day1, "16:30") }]);
  check("a session over it is refused, naming the appointment", clash && { what: clash.what, name: clash.name }, { what: "appointment", name: "Maquillaje" });
  check("a session at another time is fine", await sessionClash(studio.id, ana.id, [{ start: at(day1, "10:00"), end: at(day1, "12:00") }]), null);

  const course = await db.course.create({
    data: {
      studioId: studio.id,
      staffId: ana.id,
      name: "Automaquillaje",
      capacity: 2,
      priceCents: 400000,
      depositCents: 100000,
      sessions: {
        create: [
          { studioId: studio.id, staffId: ana.id, startsAt: at(day1, "10:00"), endsAt: at(day1, "12:00") },
          { studioId: studio.id, staffId: ana.id, startsAt: at(day2, "10:00"), endsAt: at(day2, "12:00") },
        ],
      },
    },
  });
  check(
    "another course on the same time is refused",
    (await sessionClash(studio.id, ana.id, [{ start: at(day2, "11:00"), end: at(day2, "13:00") }]))?.what,
    "course",
  );
  check(
    "but editing the same course does not clash with itself",
    await sessionClash(studio.id, ana.id, [{ start: at(day2, "10:00"), end: at(day2, "12:00") }], course.id),
    null,
  );

  console.log("\nHer appointments cannot land on a course session");
  const staffBook = await bookAppointment({
    studio,
    clientId: lucia.id,
    serviceId: service.id,
    staffId: ana.id,
    startsAt: at(day1, "11:00"),
    source: "STAFF",
    collectDeposit: false,
    allowBlocked: true,
  });
  check("from the agenda, even forced, it says she teaches then", !staffBook.ok && staffBook.code, "COURSE_TIME");
  const onlineBook = await bookAppointment({
    studio,
    clientId: lucia.id,
    serviceId: service.id,
    staffId: ana.id,
    startsAt: at(day1, "11:00"),
    source: "CLIENT_PUBLIC",
    collectDeposit: false,
  });
  check("online it is simply not available", !onlineBook.ok && onlineBook.code, "UNAVAILABLE");
  const found = await availabilityQuery(studio, { serviceId: service.id, staffId: ana.id, fromDate: day1, days: 1 });
  const times = (found ? findSlots(found.query) : []).flatMap((d) => d.slots.map((s) => formatTime(s.start, TZ, "es")));
  check("the booking page offers 9:00 but nothing from 9:30 to 11:30", [times.includes("09:00"), times.some((t) => t >= "09:30" && t <= "11:30")], [true, false]);
  check("and offers 12:00 again", times.includes("12:00"), true);
  const appt = booked.ok ? await db.appointment.findUniqueOrThrow({ where: { id: booked.appointmentId } }) : null;
  const { rescheduleAppointment } = await import("../src/lib/appointments/book");
  const moved = appt
    ? await rescheduleAppointment({ studio, appointmentId: appt.id, startsAt: at(day2, "10:30"), staffId: ana.id, by: "staff" })
    : null;
  check("moving an appointment onto a session is refused", moved && !moved.ok && moved.code, "COURSE_TIME");

  console.log("\nSigning up");
  const t0 = new Date();
  const a = await enroll({ studio, courseId: course.id, name: "Ana Clara", phone: "091 000 001", now: t0 });
  check("the first place is held for the seña", a.ok && a.pending, true);
  const again = await enroll({ studio, courseId: course.id, name: "Ana Clara", phone: "+598 91 000 001", now: t0 });
  check("the same phone again does not get a second place, nor the link", again, { ok: false, code: "ALREADY" });
  const b = await enroll({ studio, courseId: course.id, name: "Bea", phone: "091 000 002", now: t0 });
  check("the second place too", b.ok, true);
  const c = await enroll({ studio, courseId: course.id, name: "Caro", phone: "091 000 003", now: t0 });
  check("the third is refused: full", c, { ok: false, code: "FULL" });
  check("two places taken", await placesTaken(course.id, t0), 2);
  const listed = (await openCourses(studio.id, t0)).find((x) => x.id === course.id);
  check("the booking page shows it with no places left", listed?.placesLeft, 0);

  console.log("\nMoney arriving");
  const ea = a.ok ? await db.courseEnrollment.findFirstOrThrow({ where: { id: a.enrollmentId } }) : null;
  const eb = b.ok ? await db.courseEnrollment.findFirstOrThrow({ where: { id: b.enrollmentId } }) : null;
  await db.payment.create({
    data: { studioId: studio.id, studentId: eb!.clientId, courseEnrollmentId: eb!.id, amountCents: 100000, currency: "UYU", method: "MERCADO_PAGO", status: "PENDING", providerPaymentId: "mp-b" },
  });
  check(
    "B's seña in time confirms her",
    await settleCourseDeposit({ enrollmentId: eb!.id, providerPaymentId: "mp-b", status: "APPROVED", amountCents: 100000, now: t0 }),
    "confirmed",
  );
  check("and a repeated webhook does nothing", await settleCourseDeposit({ enrollmentId: eb!.id, providerPaymentId: "mp-b", status: "APPROVED", amountCents: 100000, now: t0 }), "ignored");
  console.log("\nA hold nobody pays comes back");
  const later = new Date(t0.getTime() + 20 * MINUTE);
  check("one place is free once A's hold lapses", await placesTaken(course.id, later), 1);
  check("the sweep cancels it", await expireCourseHolds(studio.id, later), 1);
  const c2 = await enroll({ studio, courseId: course.id, name: "Caro", phone: "091 000 003", now: later });
  check("so the next person gets in", c2.ok, true);

  console.log("\nMoney arriving late");
  await db.payment.create({
    data: { studioId: studio.id, studentId: ea!.clientId, courseEnrollmentId: ea!.id, amountCents: 100000, currency: "UYU", method: "MERCADO_PAGO", status: "PENDING", providerPaymentId: "pref-a" },
  });
  check("less than the seña is not a seña", await settleCourseDeposit({ enrollmentId: ea!.id, providerPaymentId: "mp-a", status: "APPROVED", amountCents: 50, now: later }), "ignored");
  check(
    "A pays after her place went, and the course is full: owed back",
    await settleCourseDeposit({ enrollmentId: ea!.id, providerPaymentId: "mp-a", status: "APPROVED", amountCents: 100000, now: later }),
    "paid_too_late",
  );
  const eaAfter = await db.courseEnrollment.findUniqueOrThrow({ where: { id: ea!.id } });
  check("she stays out, marked to refund", [eaAfter.status, eaAfter.depositStatus], ["CANCELLED", "REFUNDED"]);
  const paidA = await db.payment.findFirstOrThrow({ where: { courseEnrollmentId: ea!.id } });
  check("her payment is recorded against the provider's id", [paidA.status, paidA.providerPaymentId], ["APPROVED", "mp-a"]);
  check(
    "and every seña received is income",
    (await db.transaction.aggregate({ where: { studioId: studio.id, category: "Señas" }, _sum: { amountCents: true } }))._sum.amountCents,
    200000,
  );
  check("the course still has two places taken", await placesTaken(course.id, later), 2);

  console.log("\nA transfer");
  const ec = c2.ok ? c2.enrollmentId : "";
  const transfer = await submitCourseTransfer(ec, later);
  check("she gets a code for the receipt", Boolean(transfer?.shortCode), true);
  const ecHeld = await db.courseEnrollment.findUniqueOrThrow({ where: { id: ec } });
  check("and her place waits for the check instead of lapsing", ecHeld.holdExpiresAt, null);
  const muchLater = new Date(later.getTime() + 60 * MINUTE);
  check("the sweep leaves it alone", await expireCourseHolds(studio.id, muchLater), 0);
  check("and her place still counts as taken", await placesTaken(course.id, muchLater), 2);
  check(
    "so signing up again with her phone is still refused",
    await enroll({ studio, courseId: course.id, name: "Caro", phone: "091000003", now: muchLater }),
    { ok: false, code: "ALREADY" },
  );
  check("the business approves it", await approveCourseTransfer(studio.id, transfer!.id, ana.id), true);
  const ecDone = await db.courseEnrollment.findUniqueOrThrow({ where: { id: ec } });
  check("her place is confirmed and the seña paid", [ecDone.status, ecDone.depositStatus], ["CONFIRMED", "PAID"]);

  console.log("\nLate money with a place still free");
  const big = await db.course.create({
    data: {
      studioId: studio.id,
      staffId: ana.id,
      name: "Peinados",
      capacity: 5,
      priceCents: 300000,
      depositCents: 50000,
      sessions: { create: [{ studioId: studio.id, staffId: ana.id, startsAt: at(day1, "16:30"), endsAt: at(day1, "17:30") }] },
    },
  });
  const d = await enroll({ studio, courseId: big.id, name: "Dani", phone: "091 000 004", now: t0 });
  if (d.ok) {
    const dClient = (await db.courseEnrollment.findUniqueOrThrow({ where: { id: d.enrollmentId } })).clientId;
    await db.payment.create({
      data: { studioId: studio.id, studentId: dClient, courseEnrollmentId: d.enrollmentId, amountCents: 50000, currency: "UYU", method: "MERCADO_PAGO", status: "PENDING", providerPaymentId: "pref-d" },
    });
  }
  await expireCourseHolds(studio.id, later);
  check(
    "she keeps a place that is still there",
    d.ok && (await settleCourseDeposit({ enrollmentId: d.enrollmentId, providerPaymentId: "mp-d", status: "APPROVED", amountCents: 50000, now: later })),
    "confirmed_late",
  );

  console.log("\nNo seña, closed, or already started");
  const free = await db.course.create({
    data: {
      studioId: studio.id,
      staffId: ana.id,
      name: "Charla",
      capacity: 10,
      priceCents: 0,
      depositCents: 0,
      sessions: { create: [{ studioId: studio.id, staffId: ana.id, startsAt: at(day2, "17:00"), endsAt: at(day2, "18:00") }] },
    },
  });
  const e = await enroll({ studio, courseId: free.id, name: "Eli", phone: "091 000 005", now: t0 });
  check("without a seña the place is confirmed at once", e.ok && e.pending, false);
  await db.course.update({ where: { id: free.id }, data: { isOpen: false } });
  check("a closed course takes nobody", await enroll({ studio, courseId: free.id, name: "Flor", phone: "091 000 006", now: t0 }), { ok: false, code: "CLOSED" });
  check(
    "nor one that already started",
    await enroll({ studio, courseId: course.id, name: "Gabi", phone: "091 000 007", now: new Date(at(day1, "10:30").getTime()) }),
    { ok: false, code: "CLOSED" },
  );

  console.log("\nOne at a time");
  const ahead = await activeCourses(studio.id);
  check("courses with dates ahead are counted", ahead > 0, true);
  check("editing the only one does not count it against itself", await activeCourses(studio.id, new Date(), course.id), ahead - 1);
  const past = new Date(Date.now() + 400 * 86_400_000);
  check("once they are all over, none is running", await activeCourses(studio.id, past), 0);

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
