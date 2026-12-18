/**
 * Feature flags: a flag with no row keeps its default, OFF hides it from
 * everyone, SOME only from businesses not chosen, ALL shows it to all — and
 * the loyalty card and the sitemap filter follow the flag.
 * Run with: npx tsx scripts/verify-flags.ts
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

const CHOSEN = "verify-flags-elegido";
const OTHER = "verify-flags-otro";

async function main() {
  const { isOn, studiosWith } = await import("../src/lib/flags");
  const { syncLoyalty } = await import("../src/lib/loyalty");

  // Leave whatever the database had as it was.
  const saved = await db.featureFlag.findMany();
  await db.featureFlag.deleteMany();
  await db.studio.deleteMany({ where: { slug: { in: [CHOSEN, OTHER] } } });

  try {
    const chosen = await db.studio.create({ data: { name: "Elegido", slug: CHOSEN, brand: "beauty", vertical: "APPOINTMENTS", extras: ["seo"] } });
    const other = await db.studio.create({ data: { name: "Otro", slug: OTHER, brand: "beauty", vertical: "APPOINTMENTS" } });
    const ids = async () =>
      (await db.studio.findMany({ where: { ...(await studiosWith("seo")), slug: { in: [CHOSEN, OTHER] } }, orderBy: { slug: "asc" } })).map((s) => s.slug);

    check("seo, no row: only the chosen business", [await isOn(chosen, "seo"), await isOn(other, "seo")], [true, false]);
    check("seo, no row: the sitemap lists only it", await ids(), [CHOSEN]);
    check("loyalty, no row: everyone", [await isOn(chosen, "loyalty"), await isOn(other, "loyalty")], [true, true]);

    await db.featureFlag.create({ data: { key: "seo", mode: "OFF" } });
    check("seo OFF: nobody, chosen or not", [await isOn(chosen, "seo"), await isOn(other, "seo")], [false, false]);
    check("seo OFF: the sitemap lists none", await ids(), []);

    await db.featureFlag.update({ where: { key: "seo" }, data: { mode: "ALL" } });
    check("seo ALL: everyone", [await isOn(chosen, "seo"), await isOn(other, "seo")], [true, true]);
    check("seo ALL: the sitemap lists both", await ids(), [CHOSEN, OTHER]);

    // A client with a card switched on, then the loyalty flag switched off.
    const user = await db.user.create({ data: { studioId: other.id, email: "clienta@verify-flags.test", name: "Clienta", role: "STUDENT" } });
    const client = await db.studentProfile.create({ data: { userId: user.id } });
    await db.loyaltyProgram.create({ data: { studioId: other.id, isActive: true, stampsNeeded: 6, rewardKind: "GIFT", giftText: "Un esmalte" } });
    check("loyalty on: her card shows", (await syncLoyalty(other.id, client.id)) !== null, true);
    await db.featureFlag.create({ data: { key: "loyalty", mode: "OFF" } });
    check("loyalty OFF: no card, even with the rule on", await syncLoyalty(other.id, client.id), null);
    await db.featureFlag.update({ where: { key: "loyalty" }, data: { mode: "SOME" } });
    check("loyalty SOME, not chosen: no card", await syncLoyalty(other.id, client.id), null);
    await db.studio.update({ where: { id: other.id }, data: { extras: ["loyalty"] } });
    check("loyalty SOME, chosen: the card is back", (await syncLoyalty(other.id, client.id)) !== null, true);
  } finally {
    await db.studio.deleteMany({ where: { slug: { in: [CHOSEN, OTHER] } } });
    await db.featureFlag.deleteMany();
    if (saved.length) await db.featureFlag.createMany({ data: saved });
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
