/**
 * Staff accepting a booking without its seña: the appointment is confirmed
 * with nothing owed, an announced transfer is set aside, and the client gets
 * an ordinary confirmation that never mentions the deposit.
 * Run with: npx tsx scripts/verify-accept-without-deposit.ts
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const req = createRequire(import.meta.url);
const serverOnlyPath = req.resolve("server-only");
req.cache[serverOnlyPath] = { id: serverOnlyPath, filename: serverOnlyPath, loaded: true, exports: {} } as never;

// Keep the printed emails, to read what she was sent.
const emails: string[] = [];
console.info = (msg: unknown) => {
  if (typeof msg === "string" && msg.includes("EMAIL")) emails.push(msg);
};

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
  ok ? passed++ : failed++;
}

async function main() {
  const { findOrCreateClient } = await import("../src/lib/appointments/clients");
  const { bookAppointment } = await import("../src/lib/appointments/book");
  const { submitDepositTransfer, waiveDeposit, startDepositCheckout } = await import("../src/lib/appointments/payments");
  const { notifyAcceptedWithoutDeposit } = await import("../src/lib/appointments/notify");
  const { renderWhatsAppTemplate } = await import("../src/lib/notifications/whatsapp-templates");
  const { wallTimeToUtc } = await import("../src/lib/dates");

  const TZ = "America/Montevideo";
  await db.studio.deleteMany({ where: { slug: { in: ["verify-accept-no-deposit", "verify-accept-other"] } } });
  const studio = await db.studio.create({
    data: {
      name: "Lu Nails",
      slug: "verify-accept-no-deposit",
      vertical: "APPOINTMENTS",
      brand: "beauty",
      minNoticeMinutes: 0,
      waMode: "CLOUD",
      waMonthlyQuota: 20,
      whatsappNumber: "099 555 666",
    },
  });
  const other = await db.studio.create({ data: { name: "Otro", slug: "verify-accept-other", vertical: "APPOINTMENTS", brand: "beauty" } });
  const owner = await db.user.create({ data: { studioId: studio.id, email: "owner@accept.test", name: "Lucía", role: "OWNER" } });
  for (const weekday of [1, 2, 3, 4, 5]) {
    await db.workingHours.create({ data: { studioId: studio.id, staffId: owner.id, weekday, startMin: 540, endMin: 1080 } });
  }
  const service = await db.service.create({
    data: { studioId: studio.id, name: "Kapping", durationMin: 60, priceCents: 100000, depositType: "FIXED", depositValue: 30000 },
  });
  const at = (day: string, time: string) => wallTimeToUtc(day, time, TZ);
  const now = at("2026-11-02", "08:00");
  const ana = await findOrCreateClient(studio.id, { name: "Ana Gómez", phone: "099 111 222", email: "ana@example.test" }, { trustEmail: true });

  const book = async (startsAt: Date, clientId = ana.profile.id) => {
    const r = await bookAppointment({
      studio, clientId, serviceId: service.id, staffId: owner.id, startsAt, source: "CLIENT_PUBLIC", collectDeposit: true, now,
    });
    if (!r.ok) throw new Error(`booking failed: ${r.code}`);
    return r.appointmentId;
  };

  process.env.WHATSAPP_TOKEN = "test-token";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  const realFetch = globalThis.fetch;
  const sent: { template: string; params: string[] }[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (!String(url).includes("graph.facebook.com")) return realFetch(url, init);
    const body = JSON.parse(String(init?.body));
    sent.push({ template: body.template.name, params: body.template.components[0].parameters.map((p: { text: string }) => p.text) });
    return new Response(JSON.stringify({ messages: [{ id: `wamid.${sent.length}` }] }), { status: 200 });
  }) as typeof fetch;

  try {
    console.log("\nThe client books, the seña is pending");
    const id = await book(at("2026-11-03", "15:00"));
    let row = await db.appointment.findUniqueOrThrow({ where: { id } });
    check("held for the seña", [row.status, row.depositStatus, row.depositCents], ["PENDING_PAYMENT", "PENDING", 30000]);
    const transfer = await submitDepositTransfer(id, now);
    check("she announced a transfer", transfer?.status, "PENDING");

    console.log("\nAnother studio cannot accept it");
    check("wrong studio does nothing", await waiveDeposit({ studioId: other.id, appointmentId: id }), null);

    console.log("\nStaff accept it without the seña");
    const result = await waiveDeposit({ studioId: studio.id, appointmentId: id });
    check("accepted, remembering what was waived", result, { ok: true, waivedCents: 30000 });
    row = await db.appointment.findUniqueOrThrow({ where: { id } });
    check("confirmed, nothing owed, no hold", [row.status, row.depositStatus, row.depositCents, row.holdExpiresAt], ["CONFIRMED", "NONE", 0, null]);
    check("her announced transfer is set aside", (await db.payment.findUniqueOrThrow({ where: { id: transfer!.id } })).rejectedReason, "Aceptado sin seña");
    check("no income was recorded", await db.transaction.count({ where: { studioId: studio.id } }), 0);
    check("she can no longer be sent to pay online", await startDepositCheckout({
      appointmentId: id, payerEmail: "ana@example.test", successUrl: "x", failureUrl: "x", notificationUrl: "x",
    }), null);
    check("accepting twice does nothing", await waiveDeposit({ studioId: studio.id, appointmentId: id }), null);

    console.log("\nWhat she is sent");
    await notifyAcceptedWithoutDeposit(id, 30000, owner.name);
    const wa = sent[sent.length - 1];
    check("one WhatsApp, the plain booked template", [sent.length, wa?.template], [1, "appointment_booked"]);
    const waText = renderWhatsAppTemplate("appointment_booked", "es", wa.params);
    console.log(`\n  WhatsApp she reads:\n    ${waText.replace(/\n/g, "\n    ")}\n`);
    check("WhatsApp never mentions the seña", /seña|deposit/i.test(waText), false);
    check("and points her to the studio's WhatsApp", wa.params[4], "wa.me/59899555666");
    const email = emails[emails.length - 1] ?? "";
    console.log(`  Email she reads:\n    ${email.trim().replace(/\n/g, "\n    ")}\n`);
    check("one email, to her", email.includes("To: ana@example.test"), true);
    check("email never mentions the seña", /seña|deposit/i.test(email), false);
    check("email says it is confirmed", email.includes("turno confirmado"), true);
    const audit = await db.auditLog.findFirst({ where: { studioId: studio.id, action: "appointment.deposit_waived" } });
    check("the waiver is in the audit log, with the amount", (audit?.metadata as { waivedCents?: number } | null)?.waivedCents, 30000);

    console.log("\nAn expired hold");
    const late = await book(at("2026-11-04", "15:00"));
    await db.appointment.update({ where: { id: late }, data: { status: "EXPIRED" } });
    check("still free: it can be accepted", (await waiveDeposit({ studioId: studio.id, appointmentId: late }))?.ok, true);
    check("and is confirmed", (await db.appointment.findUniqueOrThrow({ where: { id: late } })).status, "CONFIRMED");

    const lost = await book(at("2026-11-05", "15:00"));
    await db.appointment.update({ where: { id: lost }, data: { status: "EXPIRED" } });
    const bea = await findOrCreateClient(studio.id, { name: "Bea", phone: "099 333 444" });
    await book(at("2026-11-05", "15:00"), bea.profile.id);
    check("taken by someone else: refused", await waiveDeposit({ studioId: studio.id, appointmentId: lost }), { ok: false });
    check("and left as it was", (await db.appointment.findUniqueOrThrow({ where: { id: lost } })).status, "EXPIRED");
  } finally {
    globalThis.fetch = realFetch;
    await db.studio.deleteMany({ where: { slug: { in: ["verify-accept-no-deposit", "verify-accept-other"] } } });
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
