/**
 * "Avisame cuando falte uno": who hears about an open match.
 * Run with: npx tsx scripts/verify-match-alerts.ts
 *
 * The right people, once a day, never at night, never the ones already in the
 * match; push first and email when push is not there; and a way out that works.
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const req = createRequire(import.meta.url);
const so = req.resolve("server-only");
req.cache[so] = { id: so, filename: so, loaded: true, exports: {} } as never;

process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||= "test";
process.env.VAPID_PRIVATE_KEY ||= "test";

// Nothing leaves this machine: the push library is replaced by a list.
const pushed: { endpoint: string; message: { title: string; body: string; url: string } }[] = [];
const webpush = req("web-push");
webpush.setVapidDetails = () => {};
webpush.sendNotification = async (sub: { endpoint: string }, payload: string) => {
  if (sub.endpoint.includes("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 });
  pushed.push({ endpoint: sub.endpoint, message: JSON.parse(payload) });
};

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
const device = (id: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh: "k", auth: "a" });

async function main() {
  const { rentSpace } = await import("../src/lib/venues/book");
  const m = await import("../src/lib/venues/matches");
  const a = await import("../src/lib/venues/alerts");
  const { shortClubName } = await import("../src/lib/venues/club-app");
  const { wallTimeToUtc, dateKeyInZone, weekdayInZone } = await import("../src/lib/dates");
  const { shiftDateKey } = await import("../src/lib/appointments/slots");

  const studio = await db.studio.create({
    data: {
      name: "Avisos Verify",
      slug: `avisos-${Date.now()}`,
      timezone: TZ,
      vertical: "VENUES",
      minNoticeMinutes: 0,
      bookingOpensDaysAhead: 30,
    },
  });
  const court = await db.space.create({
    data: {
      studioId: studio.id,
      name: "Cancha 1",
      kind: "Pádel",
      priceCentsPerHour: 120_000,
      durationsMin: [60],
      hours: { create: ALL_DAYS.map((weekday) => ({ weekday, startMin: 8 * 60, endMin: 23 * 60 })) },
    },
  });

  const today = dateKeyInZone(new Date(), TZ);
  const day = shiftDateKey(today, 5);
  const weekday = weekdayInZone(wallTimeToUtc(day, "20:00", TZ), TZ);
  const at = (offset: number, time: string) => wallTimeToUtc(shiftDateKey(today, offset), time, TZ);
  const book = async (time: string, level = "intermediate", phone = "099 111 222") => {
    const r = await rentSpace(studio, {
      spaceId: court.id,
      startsAt: wallTimeToUtc(day, time, TZ),
      durationMin: 60,
      contactName: "Martín Pérez",
      contactPhone: phone,
      source: "ONLINE",
      open: { playersTotal: 4, playersBooked: 2, level },
    });
    if (!r.ok) throw new Error("booking failed");
    return r.rentalId;
  };
  const due = (id: string) => db.rental.update({ where: { id }, data: { alertsDueAt: new Date() } });
  const marked = async (id: string) => Boolean((await db.rental.findUnique({ where: { id } }))?.alertsDueAt);
  const mails = () =>
    db.notificationLog
      .findMany({ where: { studioId: studio.id, template: "match_alert" }, orderBy: { recipient: "asc" } })
      .then((rows) => rows.map((r) => r.recipient));

  console.log("\nSigning up");
  const base = { name: "Ana López", phone: "098 333 444" };
  check("needs a way to be told", (await a.saveMatchAlert(studio.id, base)).ok, false);
  check("and a real email", await a.saveMatchAlert(studio.id, { ...base, email: "ana@" }), { ok: false, error: "email" });
  check("and a phone", (await a.saveMatchAlert(studio.id, { ...base, phone: "12", email: "a@b.uy" })).ok, false);
  for (const endpoint of [
    "http://fcm.googleapis.com/x",
    "https://localhost/x",
    "https://169.254.169.254/x",
    "https://evil.com/fcm.googleapis.com",
    "https://notfcm.googleapis.com.evil.com/x",
    "https://evilpush.apple.com.uy/x",
  ])
    check(`refuses to post to ${endpoint}`, (await a.saveMatchAlert(studio.id, { ...base, push: { endpoint, p256dh: "k", auth: "a" } })).ok, false);
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/x",
    "https://web.push.apple.com/x",
    "https://updates.push.services.mozilla.com/wpush/v2/x",
    "https://wns2-by3p.notify.windows.com/w/?token=x",
  ])
    check(`accepts ${new URL(endpoint).hostname}`, a.isPushEndpoint(endpoint), true);

  const ana = await a.saveMatchAlert(studio.id, { ...base, push: device("ana"), level: "intermediate", weekdays: ALL_DAYS });
  check("signs up by push", ana.ok, true);
  const anaRow = await db.matchAlert.findUnique({ where: { pushEndpoint: device("ana").endpoint } });
  check("every day ticked is any day", anaRow?.weekdays, []);
  const again = await a.saveMatchAlert(studio.id, { ...base, push: device("ana"), level: "advanced" });
  check("the same device again is still one", await db.matchAlert.count({ where: { studioId: studio.id } }), 1);
  const back = await a.saveMatchAlert(studio.id, {
    ...base,
    token: again.ok ? again.token : "",
    push: device("ana"),
    level: "intermediate",
  });
  check("changing it keeps its link", back.ok && again.ok && back.token === again.token, true);

  console.log("\nWho a match suits");
  const match = { level: "intermediate", startsAt: wallTimeToUtc(day, "20:00", TZ) };
  const any = { level: null, weekdays: [], dayparts: [] };
  check("no preference: all of them", a.alertSuits(any, match, TZ), true);
  check("another level: no", a.alertSuits({ ...any, level: "beginner" }, match, TZ), false);
  check("a match for any level: yes", a.alertSuits({ ...any, level: "beginner" }, { ...match, level: null }, TZ), true);
  check("that weekday, in the club's zone", a.alertSuits({ ...any, weekdays: [weekday] }, match, TZ), true);
  check("another weekday: no", a.alertSuits({ ...any, weekdays: [(weekday + 1) % 7] }, match, TZ), false);
  check("evening", a.alertSuits({ ...any, dayparts: ["evening"] }, match, TZ), true);
  check("morning: no", a.alertSuits({ ...any, dayparts: ["morning"] }, match, TZ), false);

  console.log("\nTelling them");
  await a.saveMatchAlert(studio.id, { name: "Beto", phone: "097 000 001", email: "beto@club.test" });
  await a.saveMatchAlert(studio.id, { name: "Pri", phone: "097 000 002", email: "pri@club.test", level: "beginner" });
  await a.saveMatchAlert(studio.id, { name: "Gone", phone: "097 000 003", push: device("gone") });
  await a.saveMatchAlert(studio.id, { name: "Martín", phone: "+598 99 111 222", email: "martin@club.test" });
  const first = await book("20:00");
  check("a booking not announced tells nobody", await a.sendMatchAlerts(first, at(1, "12:00")), 0);

  await a.announceMatch(first);
  check("announcing marks it", await marked(first), true);
  check("at 23:30 nobody is told", await a.sendMatchAlerts(first, at(0, "23:30")), 0);
  check("nor at 7:00", await a.sendMatchAlerts(first, at(1, "07:00")), 0);
  check("and it stays marked for the morning", await marked(first), true);
  const runs = await Promise.all([a.sendMatchAlerts(first, at(1, "12:00")), a.sendMatchAlerts(first, at(1, "12:00"))]);
  check("two runs at once send it once", runs.sort(), [0, 2]);
  check("push reaches the device", pushed.map((p) => p.endpoint), [device("ana").endpoint]);
  check("saying how many are missing", pushed[0]?.message.title, "Faltan 2 en Avisos Verify");
  check("and opening that match", pushed[0]?.message.url.endsWith(`/r/${studio.slug}?partido=${first}`), true);
  check("email goes to who suits, not to the organizer", await mails(), ["beto@club.test"]);
  check("a dead device with no email is dropped", await db.matchAlert.count({ where: { studioId: studio.id, name: "Gone" } }), 0);
  check("the match is no longer marked", await marked(first), false);

  const second = await book("18:00");
  await due(second);
  check("a second match the same day tells nobody again", await a.sendMatchAlerts(second, at(1, "15:00")), 0);

  console.log("\nSomeone drops out");
  const joined = await m.joinMatch(studio.id, first, { name: "Ana", phone: "098333444" });
  await m.joinMatch(studio.id, first, { name: "Caro", phone: "096 777 888" });
  await due(first);
  check("a full match tells nobody", await a.sendMatchAlerts(first, at(2, "12:00")), 0);
  check("and is not left marked", await marked(first), false);
  const left = await m.leaveMatch(joined.ok ? joined.token : "");
  await a.announceMatch(first);
  pushed.length = 0;
  check("the next day the others hear of the place", await a.sendDueMatchAlerts(studio.id, at(2, "12:00")), 1);
  check("but not who just dropped out", [Boolean(left), pushed.length], [true, 0]);
  check("it was Beto, by email", await mails(), ["beto@club.test", "beto@club.test"]);

  console.log("\nWhat is not announced");
  const held = await book("10:00");
  await db.rental.update({ where: { id: held }, data: { status: "PENDING_PAYMENT" } });
  await a.announceMatch(held);
  check("a match whose seña is not in yet", await marked(held), false);
  await due(second);
  check("one that already started", await a.sendMatchAlerts(second, at(6, "12:00")), 0);

  console.log("\nA long list");
  await db.matchAlert.deleteMany({ where: { studioId: studio.id } });
  await db.matchAlert.createMany({
    data: Array.from({ length: 130 }, (_, i) => ({
      studioId: studio.id,
      name: `J${i}`,
      phone: String(10_000_000 + i),
      pushEndpoint: `https://fcm.googleapis.com/fcm/send/l${i}-${studio.id}`,
      pushP256dh: "k",
      pushAuth: "a",
      token: `t${i}-${studio.id}`,
    })),
  });
  pushed.length = 0;
  await due(first);
  check("goes out in batches", await a.sendDueMatchAlerts(studio.id, at(3, "12:00")), 100);
  check("the next run finishes it", await a.sendDueMatchAlerts(studio.id, at(3, "12:15")), 30);
  check("and nobody hears twice", new Set(pushed.map((p) => p.endpoint)).size, 130);
  check("then it is done", await a.sendDueMatchAlerts(studio.id, at(3, "12:30")), 0);

  console.log("\nThe way out, and the icon's name");
  check("the link stops them", await a.removeMatchAlert(`t0-${studio.id}`), 1);
  check("an unknown link stops nobody", await a.removeMatchAlert("nope"), 0);
  check("nor an empty one", await a.removeMatchAlert(""), 0);
  check("whole words under the icon", shortClubName("Central Pádel Punta Carretas"), "Central Pádel");
  check("one long word stays", shortClubName("Polideportivo Norte"), "Polideportivo");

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
