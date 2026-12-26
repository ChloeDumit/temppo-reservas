import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { generateToken } from "@/lib/auth/tokens";
import { dateKeyInZone, minutesIntoDayInZone, weekdayInZone } from "@/lib/dates";
import { notify } from "@/lib/notifications";
import { pushToDevice } from "@/lib/notifications/push";
import { whenText } from "@/lib/appointments/whatsapp-text";
import { appUrlFor } from "@/lib/brand/url";
import { localePath } from "@/i18n/routing";
import type { MatchAlert } from "@/generated/prisma/client";
import { clubIconUrl } from "./club-app";
import { MATCH_LEVELS, spotsLeft } from "./matches";

/*
  "Avisame cuando falte uno".

  A player leaves a phone, the days that suit them and a way to be told: push
  on the device they are holding, email, or both. When an open match has a
  place (it was just confirmed, or someone dropped out) the ones it suits hear
  about it, once a day at most and never at night.

  A place opening marks the match (Rental.alertsDueAt) and the sending clears
  it. The reminders cron picks up whatever is still marked: matches opened at
  night, and lists too long for one go.
*/

export const DAYPARTS = ["morning", "afternoon", "evening"] as const;

/** Nobody is woken up by a padel match: notices wait for the morning. */
const QUIET_FROM = 22 * 60;
const QUIET_UNTIL = 9 * 60;

/** Sent per match in one go; the cron continues with the rest. */
const BATCH = 100;

/** One phone can hold a few (a device each), not flood a club's list. */
const MAX_PER_PHONE = 5;

/**
 * The browsers' own push services. The address comes from an anonymous
 * visitor and our server posts to it, so anything else is refused.
 */
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

export function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.test(url.hostname);
  } catch {
    return false;
  }
}

/** The same phone however it was typed: "099 111 222" and "+598 99 111 222". */
function phoneKey(phone: string | null | undefined) {
  return (phone ?? "").replace(/\D/g, "").slice(-8);
}

export type MatchAlertInput = {
  /** This browser's current alert, when it is being changed. */
  token?: string | null;
  name: string;
  phone: string;
  email?: string | null;
  level?: string | null;
  weekdays?: number[];
  dayparts?: string[];
  push?: { endpoint: string; p256dh: string; auth: string } | null;
};

export type SaveAlertResult = { ok: true; token: string } | { ok: false; error: "email" | "generic" };

export async function saveMatchAlert(studioId: string, input: MatchAlertInput): Promise<SaveAlertResult> {
  const name = String(input.name ?? "").trim().slice(0, 80);
  const phone = phoneKey(String(input.phone ?? "").slice(0, 30));
  if (!name || phone.length < 6) return { ok: false, error: "generic" };

  const email = String(input.email ?? "").trim().toLowerCase().slice(0, 200) || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "email" };

  const push = input.push;
  if (push && !(isPushEndpoint(push.endpoint) && push.p256dh && push.auth)) return { ok: false, error: "generic" };
  if (!push && !email) return { ok: false, error: "email" };

  const weekdays = [...new Set(input.weekdays ?? [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const dayparts = DAYPARTS.filter((p) => input.dayparts?.includes(p));
  const data = {
    name,
    phone,
    email,
    level: MATCH_LEVELS.includes(input.level as never) ? input.level! : null,
    // Every one ticked is the same as none: any day, any time.
    weekdays: weekdays.length === 7 ? [] : weekdays,
    dayparts: dayparts.length === DAYPARTS.length ? [] : [...dayparts],
    pushEndpoint: push?.endpoint ?? null,
    pushP256dh: push?.p256dh.slice(0, 200) ?? null,
    pushAuth: push?.auth.slice(0, 100) ?? null,
  };

  const current = input.token
    ? await db.matchAlert.findFirst({ where: { token: input.token, studioId }, select: { id: true } })
    : null;
  if (!current && (await db.matchAlert.count({ where: { studioId, phone } })) >= MAX_PER_PHONE) {
    return { ok: false, error: "generic" };
  }

  return db.$transaction(async (tx) => {
    // A device is told once: signing it up again replaces what it had.
    if (push) {
      await tx.matchAlert.deleteMany({
        where: { pushEndpoint: push.endpoint, ...(current ? { id: { not: current.id } } : {}) },
      });
    }
    if (current) {
      const saved = await tx.matchAlert.update({ where: { id: current.id }, data });
      return { ok: true, token: saved.token } as const;
    }
    const saved = await tx.matchAlert.create({ data: { ...data, studioId, token: generateToken() } });
    return { ok: true, token: saved.token } as const;
  });
}

export async function removeMatchAlert(token: string) {
  if (!token) return 0;
  return (await db.matchAlert.deleteMany({ where: { token } })).count;
}

/** Whether a match suits what someone asked for. */
export function alertSuits(
  alert: Pick<MatchAlert, "level" | "weekdays" | "dayparts">,
  match: { level: string | null; startsAt: Date },
  timeZone: string,
) {
  // A match open to any level suits everyone.
  if (alert.level && match.level && alert.level !== match.level) return false;
  if (alert.weekdays.length > 0 && !alert.weekdays.includes(weekdayInZone(match.startsAt, timeZone))) return false;
  if (alert.dayparts.length > 0) {
    const minute = minutesIntoDayInZone(match.startsAt, timeZone);
    const part = minute < 12 * 60 ? "morning" : minute < 18 * 60 ? "afternoon" : "evening";
    if (!alert.dayparts.includes(part)) return false;
  }
  return true;
}

function isQuiet(now: Date, timeZone: string) {
  const minute = minutesIntoDayInZone(now, timeZone);
  return minute >= QUIET_FROM || minute < QUIET_UNTIL;
}

/**
 * A match may have a place free. Marks it, and sends once the response is
 * out so nobody waits on other people's notices. Safe to call for any
 * booking: one that is not an open match is left alone.
 */
export async function announceMatch(rentalId: string) {
  try {
    const { count } = await db.rental.updateMany({
      where: { id: rentalId, playersTotal: { not: null }, status: "CONFIRMED", startsAt: { gt: new Date() } },
      data: { alertsDueAt: new Date() },
    });
    if (count === 0) return;
    after(() => sendMatchAlerts(rentalId).catch((error) => console.error("[match alerts]", error)));
  } catch (error) {
    // Outside a request there is no "after"; the match stays marked for the cron.
    console.warn("[match alerts] left for the cron", error instanceof Error ? error.message : error);
  }
}

/** Tells those waiting about one marked match. Returns how many were reached. */
export async function sendMatchAlerts(rentalId: string, now = new Date()): Promise<number> {
  const rental = await db.rental.findUnique({
    where: { id: rentalId },
    include: { studio: true, players: true },
  });
  if (!rental?.alertsDueAt) return 0;
  const { studio } = rental;

  const left = spotsLeft(rental);
  const over = rental.status !== "CONFIRMED" || rental.startsAt <= now || left === 0 || Boolean(studio.suspendedAt);
  if (!over && isQuiet(now, studio.timezone)) return 0;

  // Whoever clears the mark does the sending, so two runs never both do.
  const claim = await db.rental.updateMany({
    where: { id: rental.id, alertsDueAt: rental.alertsDueAt },
    data: { alertsDueAt: null },
  });
  if (over || claim.count === 0) return 0;

  const today = dateKeyInZone(now, studio.timezone);
  // The organizer and everyone who joined, including who just dropped out.
  const involved = new Set([rental.contactPhone, ...rental.players.map((p) => p.phone)].map(phoneKey));
  const waiting = await db.matchAlert.findMany({
    where: {
      studioId: studio.id,
      OR: [{ lastNotifiedOn: null }, { lastNotifiedOn: { not: today } }],
    },
    // Longest without news first.
    orderBy: [{ lastNotifiedOn: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
  });
  const suited = waiting.filter((a) => !involved.has(a.phone) && alertSuits(a, rental, studio.timezone));

  if (suited.length > BATCH) {
    await db.rental.updateMany({ where: { id: rental.id, alertsDueAt: null }, data: { alertsDueAt: now } });
  }

  const en = studio.locale === "en";
  const base = appUrlFor(studio);
  const url = `${localePath(studio.locale, `/r/${studio.slug}`)}?partido=${rental.id}`;
  const missing = en ? `${left} more needed` : left === 1 ? "Falta 1" : `Faltan ${left}`;
  const when = whenText(rental.startsAt, studio);
  const levels = en
    ? { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" }
    : { beginner: "Principiante", intermediate: "Intermedio", advanced: "Avanzado" };
  const level = levels[rental.level as keyof typeof levels];
  const detail = [when.replace(/^./, (c) => c.toUpperCase()), rental.spaceName, level].filter(Boolean).join(" · ");
  const icon = clubIconUrl(studio, 192);

  const tell = async (alert: MatchAlert) => {
    // Taken for today first: two matches at once must not both reach them.
    const turn = await db.matchAlert.updateMany({
      where: { id: alert.id, OR: [{ lastNotifiedOn: null }, { lastNotifiedOn: { not: today } }] },
      data: { lastNotifiedOn: today },
    });
    if (turn.count === 0) return false;

    if (alert.pushEndpoint && alert.pushP256dh && alert.pushAuth) {
      const outcome = await pushToDevice(
        { endpoint: alert.pushEndpoint, p256dh: alert.pushP256dh, auth: alert.pushAuth },
        {
          title: en ? `${missing} at ${studio.name}` : `${missing} en ${studio.name}`,
          body: `${detail}. ${en ? "Tap to join." : "Tocá para sumarte."}`,
          url,
          tag: `match-${rental.id}`,
          icon,
          badge: icon,
        },
      );
      if (outcome === "sent") return true;
      if (outcome === "gone") {
        // The device is gone. With no email either there is no one left to tell.
        if (!alert.email) {
          await db.matchAlert.deleteMany({ where: { id: alert.id } });
          return false;
        }
        await db.matchAlert.update({
          where: { id: alert.id },
          data: { pushEndpoint: null, pushP256dh: null, pushAuth: null },
        });
      }
    }
    if (!alert.email) return false;

    const first = alert.name.split(/\s+/)[0];
    const stop = `${base}${localePath(studio.locale, `/avisos/${alert.token}`)}`;
    return notify({
      studioId: studio.id,
      to: alert.email,
      template: "match_alert",
      subject: en ? `${missing} for a match at ${studio.name}` : `${missing} para un partido en ${studio.name}`,
      body: en
        ? `Hi ${first}, there's an open match with a place for you.\n\n${detail}\n\nThe place goes to whoever joins first: ${base}${url}\n\nYou asked ${studio.name} for these notices. To stop getting them: ${stop}`
        : `Hola ${first}, hay un partido abierto con lugar para vos.\n\n${detail}\n\nEl lugar es del primero que se sume: ${base}${url}\n\nRecibís este mail porque le pediste a ${studio.name} que te avise. Para dejar de recibirlos: ${stop}`,
      relatedType: "Rental",
      relatedId: rental.id,
    });
  };

  let reached = 0;
  const batch = suited.slice(0, BATCH);
  // A few at a time: quick for push, and within what the email service takes.
  for (let i = 0; i < batch.length; i += 5) {
    const results = await Promise.all(
      batch.slice(i, i + 5).map((alert) =>
        tell(alert).catch((error) => {
          console.error("[match alerts] send failed", error);
          return false;
        }),
      ),
    );
    reached += results.filter(Boolean).length;
  }
  return reached;
}

/** The cron's share: matches opened at night, and lists longer than a batch. */
export async function sendDueMatchAlerts(studioId: string, now = new Date()) {
  const due = await db.rental.findMany({
    where: { studioId, alertsDueAt: { not: null } },
    select: { id: true },
    orderBy: { startsAt: "asc" },
    take: 20,
  });
  let reached = 0;
  for (const { id } of due) {
    reached += await sendMatchAlerts(id, now).catch((error) => {
      console.error("[match alerts]", error);
      return 0;
    });
  }
  return reached;
}
