import "server-only";
import { clearMarks, listMarks, readMark, writeMark } from "@/lib/marks";
import { addDays, dateKeyInZone, minutesIntoDayInZone, wallTimeToUtc } from "@/lib/dates";

/*
  When the scheduled job has work to do.

  The job is called every 15 minutes, and used to query every business each
  time. That alone kept the database awake about ten hours a day. Now it does
  the full round once an hour while businesses are open, and in between it
  touches the database only when something asked to be woken at that moment:
  a waitlist offer running out, a post with an hour set. The asking is done
  with marks (see marks.ts), which cost the database nothing.
*/

const TZ = "America/Montevideo";
const FIRST_HOUR = 7;
const LAST_HOUR = 23;
const HOUR = 3_600_000;

const FULL_KEY = "sweep/full";
const WAKE_PREFIX = "sweep/wake/";

function hourKey(now: Date) {
  return `${dateKeyInZone(now, TZ)}T${Math.floor(minutesIntoDayInZone(now, TZ) / 60)}`;
}

/** When the next full round starts, strictly after `now`. */
export function nextFullSweep(now: Date): Date {
  const next = new Date(Math.floor(now.getTime() / HOUR) * HOUR + HOUR);
  const hour = Math.floor(minutesIntoDayInZone(next, TZ) / 60);
  if (hour >= FIRST_HOUR && hour <= LAST_HOUR) return next;
  const at = (day: Date) => wallTimeToUtc(dateKeyInZone(day, TZ), `${String(FIRST_HOUR).padStart(2, "0")}:00`, TZ);
  const today = at(now);
  return today > now ? today : at(addDays(now, 1));
}

/**
 * Up to when a round should remind. Normally the hours the business chose.
 * But whatever would start too soon after the next round (at eight in the
 * morning, say, with a two-hour reminder and nobody sweeping at six) is told
 * now: early is fine, minutes before or never is not.
 */
export function reminderWindowEnd(now: Date, hoursBefore: number): Date {
  const chosen = now.getTime() + hoursBefore * HOUR;
  const cannotWait = nextFullSweep(now).getTime() + Math.min(hoursBefore, 2) * HOUR;
  return new Date(Math.max(chosen, cannotWait));
}

/** Asks for the job to look at the database at `at`, whatever the hour. */
export async function wakeSweepAt(at: Date) {
  await writeMark(`${WAKE_PREFIX}${at.getTime()}`, "1");
}

export type SweepPlan = { kind: "full" | "wake" | "none"; done: () => Promise<void> };

/**
 * What this call of the job should do, decided without the database. Without
 * marks it is always the full round. `done` is called once the work succeeded,
 * so a round that failed is tried again fifteen minutes later.
 */
export async function planSweep(now = new Date()): Promise<SweepPlan> {
  const [last, wakes] = await Promise.all([readMark(FULL_KEY), listMarks(WAKE_PREFIX)]);
  if (last === undefined || wakes === undefined) return { kind: "full", done: async () => {} };

  const due = wakes.filter((key) => Number(key.slice(WAKE_PREFIX.length)) <= now.getTime());
  const hour = Math.floor(minutesIntoDayInZone(now, TZ) / 60);
  const key = hourKey(now);

  if (hour >= FIRST_HOUR && hour <= LAST_HOUR && last !== key) {
    return { kind: "full", done: async () => void (await Promise.all([writeMark(FULL_KEY, key), clearMarks(due)])) };
  }
  if (due.length) return { kind: "wake", done: () => clearMarks(due) };
  return { kind: "none", done: async () => {} };
}
