/**
 * A club accepting a court booking without its seña: confirmed with nothing
 * owed, never released on its own, no income invented, and a player notice
 * that does not mention a deposit.
 * Run with: npx tsx scripts/verify-venue-accept-without-deposit.ts
 */
import "dotenv/config";
import { createRequire } from "node:module";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const req = createRequire(import.meta.url);
const so = req.resolve("server-only");
req.cache[so] = { id: so, filename: so, loaded: true, exports: {} } as never;

// Keep the printed emails, to read what the player was sent.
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

const TZ = "America/Montevideo";
const SLUG = "verify-court-no-deposit";

async function main() {
  const { rentSpace, cancelRental } = await import("../src/lib/venues/book");
  const { waiveRentalDeposit, submitRentalTransfer, settleRentalDeposit, expireRentalHolds } = await import("../src/lib/venues/payments");
  const { notifyRentalAcceptedWithoutDeposit } = await import("../src/lib/venues/notify");
  const { openMatches } = await import("../src/lib/venues/matches");
  const { findOrCreateClient } = await import("../src/lib/appointments/clients");
  const { renderWhatsAppTemplate } = await import("../src/lib/notifications/whatsapp-templates");
  const { wallTimeToUtc, dateKeyInZone } = await import("../src/lib/dates");

  await db.studio.deleteMany({ where: { slug: SLUG } });
  const studio = await db.studio.create({
    data: {
      name: "Club Verify", slug: SLUG, timezone: TZ, vertical: "VENUES", minNoticeMinutes: 0, slotStepMinutes: 30,
      waMode: "CLOUD", waMonthlyQuota: 20, whatsappNumber: "099 555 666",
    },
  });
  const court = await db.space.create({
    data: {
      studioId: studio.id, name: "Cancha 1", kind: "Pádel", priceCentsPerHour: 100_000, durationsMin: [60],
      depositType: "PERCENT", depositValue: 50,
      hours: { create: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startMin: 480, endMin: 1380 })) },
    },
  });
  const ana = await findOrCreateClient(studio.id, { name: "Ana Gómez", phone: "099 111 222", email: "ana@verify-accept.uy" });
  const day = dateKeyInZone(new Date(Date.now() + 5 * 86_400_000), TZ);

  const book = async (time: string, open?: { playersTotal: number; playersBooked: number }) => {
    const r = await rentSpace(studio, {
      spaceId: court.id, startsAt: wallTimeToUtc(day, time, TZ), durationMin: 60, clientId: ana.profile.id,
      contactName: "Ana Gómez", contactPhone: "099 111 222", contactEmail: "ana@verify-accept.uy",
      collectDeposit: true, source: "ONLINE", open,
    });
    if (!r.ok) throw new Error(`booking failed: ${r.code}`);
    return r.rentalId;
  };
  const row = (id: string) => db.rental.findUniqueOrThrow({ where: { id } });
  const income = async () =>
    (await db.transaction.aggregate({ where: { studioId: studio.id, type: "INCOME" }, _sum: { amountCents: true } }))._sum.amountCents ?? 0;
  const checkout = (rentalId: string, preference: string) =>
    db.payment.create({
      data: {
        studioId: studio.id, studentId: ana.profile.id, rentalId, amountCents: 50_000, currency: "UYU",
        method: "MERCADO_PAGO", status: "PENDING", providerPaymentId: preference,
      },
    });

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
    console.log("\nAn open match waiting for its seña");
    const id = await book("20:00", { playersTotal: 4, playersBooked: 2 });
    const transfer = await submitRentalTransfer(id);
    check("held, and not listed yet", [(await row(id)).status, (await openMatches(studio.id)).length], ["PENDING_PAYMENT", 0]);
    check("another club cannot accept it", await waiveRentalDeposit({ studioId: "otro", rentalId: id }), null);

    console.log("\nThe club accepts it without the seña");
    check("accepted", await waiveRentalDeposit({ studioId: studio.id, rentalId: id }), { ok: true, waivedCents: 50_000 });
    let r = await row(id);
    check("confirmed, nothing owed, no hold", [r.status, r.depositStatus, r.depositCents, r.holdExpiresAt], ["CONFIRMED", "NONE", 0, null]);
    check("the announced transfer leaves Pagos", (await db.payment.findUniqueOrThrow({ where: { id: transfer!.id } })).rejectedReason, "Aceptado sin seña");
    check("no income was recorded", await income(), 0);
    check("the sweep leaves it alone", await expireRentalHolds(studio.id, new Date(Date.now() + 86_400_000)), 0);
    check("the open match is listed now", (await openMatches(studio.id)).map((m) => m.id), [id]);
    check("accepting twice does nothing", await waiveRentalDeposit({ studioId: studio.id, rentalId: id }), null);

    console.log("\nWhat the player is sent");
    await notifyRentalAcceptedWithoutDeposit(id);
    check("one WhatsApp, the plain booked template", sent.map((s) => s.template), ["rental_booked"]);
    const text = renderWhatsAppTemplate("rental_booked", "es", sent[0]?.params ?? []);
    console.log(`\n    ${text.replace(/\n/g, "\n    ")}\n`);
    check("it never mentions the seña", /seña|deposit/i.test(text), false);
    const email = emails.at(-1) ?? "";
    console.log(`    ${email.trim().replace(/\n/g, "\n    ")}\n`);
    check("the email goes to the player", email.includes("ana@verify-accept.uy"), true);
    check("and never mentions it either", /seña|deposit/i.test(email), false);

    console.log("\nThe player had Mercado Pago open and pays anyway");
    const paying = await book("18:00");
    await checkout(paying, "preference-1");
    await waiveRentalDeposit({ studioId: studio.id, rentalId: paying });
    // Mercado Pago's event carries the payment's id, not the checkout's.
    const pay = { rentalId: paying, providerPaymentId: "mp-1", status: "APPROVED" as const, amountCents: 50_000 };
    check("the money is taken in", await settleRentalDeposit(pay), "confirmed");
    r = await row(paying);
    check("as the seña it is", [r.status, r.depositStatus, r.depositCents], ["CONFIRMED", "PAID", 50_000]);
    check("counted once, for what was paid", [await settleRentalDeposit(pay), await income()], ["ignored", 50_000]);
    const paid = await db.payment.findFirstOrThrow({ where: { rentalId: paying }, include: { transactions: true } });
    check("and Pagos shows it approved", [paid.status, paid.providerPaymentId, paid.transactions.map((t) => t.amountCents)], ["APPROVED", "mp-1", [50_000]]);
    check("a paid booking has nothing to waive", await waiveRentalDeposit({ studioId: studio.id, rentalId: paying }), null);

    console.log("\nA hold that ran out");
    const late = await book("16:00");
    await db.rental.update({ where: { id: late }, data: { holdExpiresAt: new Date(Date.now() - 60_000) } });
    await expireRentalHolds(studio.id, new Date());
    check("still free: it can be accepted", (await waiveRentalDeposit({ studioId: studio.id, rentalId: late }))?.ok, true);
    check("and is confirmed", (await row(late)).status, "CONFIRMED");

    const lost = await book("14:00");
    await db.rental.update({ where: { id: lost }, data: { holdExpiresAt: new Date(Date.now() - 60_000) } });
    await book("14:00");
    check("taken by someone else: refused", await waiveRentalDeposit({ studioId: studio.id, rentalId: lost }), { ok: false });
    check("and left as it was", (await row(lost)).status, "PENDING_PAYMENT");

    const called = await book("12:00");
    await cancelRental(studio.id, called, "client");
    check("one the player cancelled stays cancelled", await waiveRentalDeposit({ studioId: studio.id, rentalId: called }), null);
  } finally {
    globalThis.fetch = realFetch;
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
