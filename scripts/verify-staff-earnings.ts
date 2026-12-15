/**
 * What each professional earns and what goes to the business: each service's
 * amount for the business, only appointments that happened, the owner's all
 * the business's, and someone off the team still counted for a month she worked.
 * Run with: npx tsx scripts/verify-staff-earnings.ts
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

const SLUG = "verify-earnings-";
const DAY = 86_400_000;

async function main() {
  const { appointmentBusinessCents, staffEarnings, staffAppointmentsDone } = await import("../src/lib/appointments/earnings");

  console.log("\nLa cuenta");
  check("the service's amount goes to the business", appointmentBusinessCents(90_000, 30_000), 30_000);
  check("no amount: all hers", [appointmentBusinessCents(90_000, null), appointmentBusinessCents(90_000, 0)], [0, 0]);
  check("never more than what was charged", appointmentBusinessCents(20_000, 30_000), 20_000);

  await db.studio.deleteMany({ where: { slug: { startsWith: SLUG } } });
  const studio = await db.studio.create({ data: { name: "Ingresos de Prueba", slug: `${SLUG}a`, brand: "beauty", vertical: "APPOINTMENTS" } });
  try {
    const [owner, sofi, ana, gone] = await Promise.all(
      [
        { name: "Lu", role: "OWNER" as const },
        { name: "Sofi", role: "INSTRUCTOR" as const },
        { name: "Ana", role: "INSTRUCTOR" as const },
        { name: "Ex", role: "INSTRUCTOR" as const, isActive: false },
      ].map((u, i) => db.user.create({ data: { studioId: studio.id, email: `u${i}@verify-earnings.test`, ...u } })),
    );
    const clientUser = await db.user.create({ data: { studioId: studio.id, name: "Clienta", role: "STUDENT", studentProfile: { create: {} } }, include: { studentProfile: true } });
    const clientId = clientUser.studentProfile!.id;

    const now = new Date();
    const at = (days: number) => new Date(now.getTime() + days * DAY);
    const lashes = await db.service.create({ data: { studioId: studio.id, name: "Pestañas", durationMin: 60, priceCents: 150_000, businessCutCents: 50_000 } });
    const nails = await db.service.create({ data: { studioId: studio.id, name: "Semi", durationMin: 60, priceCents: 90_000, businessCutCents: 30_000 } });
    let n = 0;
    const appt = (staffId: string, priceCents: number, status: "COMPLETED" | "NO_SHOW" | "CANCELLED" | "CONFIRMED", day: number, serviceId?: string) =>
      db.appointment.create({
        data: {
          studioId: studio.id, staffId, clientId, serviceId, serviceName: "Semi", priceCents, status,
          startsAt: at(day), endsAt: at(day), blockedUntil: at(day), manageTokenHash: `verify-earnings-${n++}-${Date.now()}`,
        },
      });
    await Promise.all([
      appt(sofi.id, 90_000, "COMPLETED", -3, nails.id),
      appt(sofi.id, 72_000, "COMPLETED", -2, nails.id),
      appt(sofi.id, 90_000, "NO_SHOW", -2),
      appt(sofi.id, 90_000, "CANCELLED", -1),
      appt(sofi.id, 90_000, "CONFIRMED", 2),
      appt(sofi.id, 90_000, "COMPLETED", -40),
      appt(ana.id, 60_000, "COMPLETED", -1),
      appt(ana.id, 150_000, "COMPLETED", -1, lashes.id),
      appt(sofi.id, 150_000, "COMPLETED", -40, lashes.id),
      appt(owner.id, 150_000, "COMPLETED", -1),
      appt(gone.id, 80_000, "COMPLETED", -5, nails.id),
    ]);

    const range = { from: at(-10), to: at(10) };
    const rows = await staffEarnings(studio.id, range);
    const row = (id: string) => rows.find((r) => r.staffId === id)!;

    console.log("\nPor profesional");
    check("only what happened, in the dates", [row(sofi.id).appointments, row(sofi.id).billedCents], [2, 162_000]);
    check("the service's amount on each, even after a coupon", [row(sofi.id).businessCents, row(sofi.id).staffCents], [60_000, 102_000]);
    check("a service without an amount is all hers", [row(ana.id).businessCents, row(ana.id).staffCents], [50_000, 60_000 + 100_000]);
    check("the owner's are all the business's", [row(owner.id).isOwner, row(owner.id).businessCents, row(owner.id).staffCents], [true, 150_000, 0]);
    check("off the team, still there for when she worked", [row(gone.id).billedCents, row(gone.id).businessCents], [80_000, 30_000]);
    check("and gone from a month she did not", (await staffEarnings(studio.id, { from: at(-2), to: at(10) })).some((r) => r.staffId === gone.id), false);

    console.log("\nLo de cada una");
    const mine = await staffEarnings(studio.id, range, sofi.id);
    check("a professional gets only her own row", mine.map((r) => r.staffId), [sofi.id]);
    const lines = await staffAppointmentsDone(studio.id, sofi.id, range);
    check("her detail adds up to her total", lines.reduce((s, a) => s + a.priceCents - appointmentBusinessCents(a.priceCents, a.service?.businessCutCents), 0), mine[0].staffCents);
  } finally {
    await db.studio.deleteMany({ where: { slug: { startsWith: SLUG } } });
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
