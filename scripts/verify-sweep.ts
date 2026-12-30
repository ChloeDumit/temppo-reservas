/**
 * When the scheduled job touches the database, and how the bell asks for news
 * without it. Runs against a local Netlify Blobs server.
 * Run with: npx tsx scripts/verify-sweep.ts
 */
import "dotenv/config";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { BlobsServer } from "@netlify/blobs/server";

const req = createRequire(import.meta.url);
const serverOnlyPath = req.resolve("server-only");
req.cache[serverOnlyPath] = { id: serverOnlyPath, filename: serverOnlyPath, loaded: true, exports: {} } as never;

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${ok ? "" : ` — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`}`);
  ok ? passed++ : failed++;
}

async function main() {
  const { planSweep, nextFullSweep, reminderWindowEnd, wakeSweepAt } = await import("../src/lib/sweep");
  const { inboxChanged, inboxMark, inboxPass, readInboxPass } = await import("../src/lib/notifications/inbox-mark");
  const { wallTimeToUtc } = await import("../src/lib/dates");
  const at = (time: string, day = "2026-10-16") => wallTimeToUtc(day, time, "America/Montevideo");

  console.log("\nWithout marks (another host, a laptop)");
  delete process.env.NETLIFY_BLOBS_CONTEXT;
  check("every call does the full round", (await planSweep(at("03:15"))).kind, "full");
  check("and the bell is told to load the list", await inboxMark("u1"), null);

  const directory = await mkdtemp(path.join(tmpdir(), "marks-"));
  const server = new BlobsServer({ directory, token: "t" });
  const { port } = await server.start();
  const url = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(
    JSON.stringify({ edgeURL: url, uncachedEdgeURL: url, siteID: "s", token: "t" }),
  ).toString("base64");

  try {
    console.log("\nA day of calls, every 15 minutes");
    let full = 0;
    let none = 0;
    for (let i = 0; i < 96; i++) {
      const plan = await planSweep(new Date(at("00:00").getTime() + i * 15 * 60_000));
      if (plan.kind === "full") full++;
      if (plan.kind === "none") none++;
      await plan.done();
    }
    check("one full round an hour from 7 to 23, nothing otherwise", [full, none], [17, 79]);

    console.log("\nA round that fails");
    check("starts at its hour", (await planSweep(at("09:00", "2026-10-17"))).kind, "full");
    check("is tried again at the next call", (await planSweep(at("09:15", "2026-10-17"))).kind, "full");
    await (await planSweep(at("09:15", "2026-10-17"))).done();
    check("and not after it worked", (await planSweep(at("09:30", "2026-10-17"))).kind, "none");

    console.log("\nSomething with an hour of its own");
    await wakeSweepAt(at("03:20", "2026-10-18"));
    check("is not early", (await planSweep(at("03:15", "2026-10-18"))).kind, "none");
    const wake = await planSweep(at("03:30", "2026-10-18"));
    check("wakes the job, even at night", wake.kind, "wake");
    await wake.done();
    check("once", (await planSweep(at("03:45", "2026-10-18"))).kind, "none");

    console.log("\nReminders between rounds");
    check("the next round is the next hour", nextFullSweep(at("12:00")), at("13:00"));
    check("and after 23, seven in the morning", nextFullSweep(at("23:00")), at("07:00", "2026-10-17"));
    check("also from the small hours", nextFullSweep(at("02:10")), at("07:00"));
    check("24 hours before stays 24 hours before", reminderWindowEnd(at("12:00"), 24), at("12:00", "2026-10-17"));
    // With one hour chosen, every start time must be reminded by some round, an hour ahead or more.
    let late = 0;
    const rounds: Date[] = [];
    for (let t = at("07:00", "2026-10-16"); t < at("07:00", "2026-10-19"); t = nextFullSweep(t)) rounds.push(t);
    for (let t = at("12:00", "2026-10-16").getTime(); t < at("07:00", "2026-10-18").getTime(); t += 5 * 60_000) {
      const start = new Date(t);
      const told = rounds.find((r) => r < start && start <= reminderWindowEnd(r, 1));
      if (!told || start.getTime() - told.getTime() < 3_600_000) late++;
    }
    check("nobody is reminded late or missed, at any hour", late, 0);

    console.log("\nThe bell");
    const before = await inboxMark("u1");
    check("an inbox nobody wrote to", before, "");
    await inboxChanged("u1");
    const after = await inboxMark("u1");
    check("changes when something arrives", after !== before && after !== null, true);
    check("and stays put after", await inboxMark("u1"), after);
    check("nobody else's changes", await inboxMark("u2"), "");
    check("the pass names its reader", readInboxPass(inboxPass("u1")), "u1");
    check("a made-up pass is refused", readInboxPass("eyJpbmJveE9mIjoidTEifQ.nope"), null);
  } finally {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main();
