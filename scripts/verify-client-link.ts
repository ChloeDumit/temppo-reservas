/**
 * The client's link to her upcoming bookings: what each kind of link shows,
 * and that a phone number alone never opens someone else's.
 * Run with: npx tsx scripts/verify-client-link.ts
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

async function main() {
  const { findOrCreateClient } = await import("../src/lib/appointments/clients");
  const { cancelAppointment, findByManageToken, manageTokenFor } = await import("../src/lib/appointments/book");
  const { clientLinkToken, deviceLinkOf, firstBookingOf, linkCovers, readClientLink, upcomingFor } = await import(
    "../src/lib/appointments/client-link"
  );

  await db.studio.deleteMany({ where: { slug: { in: ["verify-client-link", "verify-client-link-2"] } } });
  const studio = await db.studio.create({ data: { name: "Links", slug: "verify-client-link", vertical: "APPOINTMENTS", brand: "beauty" } });
  const other = await db.studio.create({ data: { name: "Otro", slug: "verify-client-link-2", vertical: "APPOINTMENTS", brand: "beauty" } });
  const owner = await db.user.create({ data: { studioId: studio.id, email: "owner@links.test", name: "Owner", role: "OWNER" } });
  const now = new Date("2026-11-02T11:00:00Z");
  let hour = 0;
  const make = (clientId: string, serviceName: string, extra: Record<string, unknown> = {}) => {
    const startsAt = new Date(now.getTime() + (24 + hour++) * 3_600_000);
    const endsAt = new Date(startsAt.getTime() + 1_800_000);
    return db.appointment.create({
      data: {
        studioId: studio.id, staffId: owner.id, clientId, serviceName, startsAt, endsAt, blockedUntil: endsAt,
        priceCents: 1000, source: "CLIENT_PUBLIC", manageTokenHash: `verify-link-${hour}-${studio.id}`, ...extra,
      },
    });
  };
  const names = async (link: { kind: "device" | "client"; id: string }) =>
    (await upcomingFor(link, now))?.appointments.map((a) => a.serviceName) ?? null;

  const { profile: ana } = await findOrCreateClient(studio.id, { name: "Ana", phone: "099 111 222" });
  const { profile: beto } = await findOrCreateClient(studio.id, { name: "Beto", phone: "099 333 444" });

  console.log("\nTokens");
  const device = { kind: "device" as const, id: "abc123" };
  const token = clientLinkToken(device);
  check("a link reads back", readClientLink(token), device);
  check("a changed id does not", readClientLink(token.replace("abc123", "abc124")), null);
  check("nor one kind passed off as the other", readClientLink(`c${token.slice(1)}`), null);
  check("nor nonsense", [readClientLink("d"), readClientLink(""), readClientLink(ana.id), readClientLink(`c${ana.id}`)], [null, null, null, null]);
  check("no dots, which the middleware would skip", token.includes("."), false);

  console.log("\nWhat each link shows");
  const first = await make(ana.id, "first");
  const joined = await firstBookingOf(studio.id, ana.id, [first.id]);
  check("the next booking from the same browser joins the first", joined, first.id);
  const second = await make(ana.id, "second", { bookedWithId: joined });
  const staff = await make(ana.id, "by staff", { source: "STAFF" });
  // Someone else types Ana's phone: same client, but not from her browser.
  const { profile: typed } = await findOrCreateClient(studio.id, { name: "Otra", phone: "+598 99 111 222" });
  const stranger = await make(typed.id, "stranger");
  check("typing her phone lands on her file", typed.id, ana.id);
  check("yet that booking's link shows only itself", await names(deviceLinkOf(stranger)!), ["stranger"]);
  check("hers shows what she booked", await names(deviceLinkOf(second)!), ["first", "second"]);
  check("a booking made by staff offers no link of its own", deviceLinkOf(staff), null);
  check("the business's link shows the whole file", await names({ kind: "client", id: ana.id }), ["first", "second", "by staff", "stranger"]);
  await make(beto.id, "beto");
  check("and nobody else's", await names({ kind: "client", id: beto.id }), ["beto"]);
  check("a browser does not mix two clients", await firstBookingOf(studio.id, beto.id, [first.id]), null);
  check("or two businesses", await firstBookingOf(other.id, ana.id, [first.id]), null);
  check("or join a staff booking", await firstBookingOf(studio.id, ana.id, [staff.id]), null);
  check("a link covers its own bookings only", [linkCovers(deviceLinkOf(second)!, first), linkCovers(deviceLinkOf(second)!, stranger)], [true, false]);

  console.log("\nStill to come");
  await make(beto.id, "past", { startsAt: new Date(now.getTime() - 7_200_000), endsAt: new Date(now.getTime() - 3_600_000), blockedUntil: new Date(now.getTime() - 3_600_000) });
  await make(beto.id, "held", { status: "PENDING_PAYMENT", holdExpiresAt: new Date(now.getTime() + 60_000) });
  await make(beto.id, "hold over", { status: "PENDING_PAYMENT", holdExpiresAt: new Date(now.getTime() - 60_000) });
  await make(beto.id, "cancelled", { status: "CANCELLED" });
  check("past, cancelled and lapsed ones are left out", await names({ kind: "client", id: beto.id }), ["beto", "held"]);

  console.log("\nOpening one from the list");
  check("its link opens that booking", (await findByManageToken(manageTokenFor(first.id)))?.id, first.id);
  check("a list link does not open a booking", await findByManageToken(clientLinkToken({ kind: "device", id: first.id })), null);
  check("nor does a booking link open a list", readClientLink(manageTokenFor(first.id)), null);
  await cancelAppointment({ studio, appointmentId: first.id, by: "client", now });
  check("cancelling the first keeps the link for the rest", await names(deviceLinkOf(second)!), ["second"]);

  await db.studio.deleteMany({ where: { id: { in: [studio.id, other.id] } } });
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
