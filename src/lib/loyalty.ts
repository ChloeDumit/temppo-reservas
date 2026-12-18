import "server-only";
import { randomBytes } from "node:crypto";
import type { LoyaltyProgram, LoyaltyReward, LoyaltyRewardKind, Vertical } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { isOn } from "@/lib/flags";
import { isMixedNow } from "@/lib/verticals-server";
import { studioVerticals } from "@/lib/verticals";

/*
  The attendance card. A business sets one rule ("cada 10 clases, 1 gratis";
  "cada 6 turnos, 20% en el próximo"; "cada 8 partidos, una botella de agua")
  and every client fills a card of stamps:

  - a stamp is a visit that happened: a class attended (or booked and already
    run, for studios that don't take attendance), an appointment done (or
    confirmed and already over), a court played. Cancellations and no-shows
    never count.
  - only visits since the rule was switched on (`countsFrom`) count.
  - when a card fills, the prize is issued on the spot: a class added to her
    pack, a one-use personal coupon, or a gift the business marks delivered.

  There is no counter to keep in step: the stamps are counted from the visits
  each time, and each prize records how many stamps it used. Prizes are
  numbered per client and unique, so two pages syncing at once cannot issue
  the same one twice.
*/

const DAY = 86_400_000;
/** A coupon prize lasts three months, a class prize two. */
const COUPON_DAYS = 90;
const CREDIT_DAYS = 60;

export type LoyaltyRule = Pick<LoyaltyProgram, "stampsNeeded" | "rewardKind" | "percentOff" | "giftText">;

export type LoyaltyCard = {
  program: LoyaltyProgram;
  /** Stamps on the card being filled now. */
  stamps: number;
  needed: number;
  /** Every visit counted since the rule began. */
  visits: number;
  rewards: LoyaltyReward[];
  /** Prizes issued by this very sync, to celebrate. */
  fresh: LoyaltyReward[];
};

/** What she wins, in a few words, in the business's language. */
export function rewardLabel(rule: LoyaltyRule, vertical: Vertical, locale: string) {
  const en = locale === "en";
  if (rule.rewardKind === "CREDIT") return en ? "1 free class" : "1 clase de regalo";
  if (rule.rewardKind === "DISCOUNT") {
    const p = rule.percentOff ?? 0;
    const next =
      vertical === "CLASSES"
        ? en ? "your next pack" : "tu próximo pack"
        : vertical === "VENUES"
          ? en ? "your next booking" : "tu próxima reserva"
          : en ? "your next appointment" : "tu próximo turno";
    return en ? `${p}% off ${next}` : `${p}% de descuento en ${next}`;
  }
  return rule.giftText?.trim() || (en ? "A gift" : "Un regalo");
}

/** "cada 10 clases" */
export function visitNoun(vertical: Vertical, count: number, locale: string) {
  const en = locale === "en";
  const one = count === 1;
  if (vertical === "CLASSES") return en ? (one ? "class" : "classes") : one ? "clase" : "clases";
  if (vertical === "VENUES") return en ? (one ? "game" : "games") : one ? "partido" : "partidos";
  return en ? (one ? "visit" : "visits") : one ? "turno" : "turnos";
}

/** Visits that count, for one client, since the rule began. */
export async function countVisits(studioId: string, vertical: Vertical, clientId: string, from: Date, now = new Date()) {
  if (vertical === "CLASSES") {
    return db.booking.count({
      where: {
        studioId,
        studentId: clientId,
        status: { in: ["ATTENDED", "BOOKED"] },
        classInstance: { status: "SCHEDULED", startsAt: { gte: from, lt: now } },
      },
    });
  }
  if (vertical === "VENUES") {
    return db.rental.count({
      where: { studioId, clientId, status: "CONFIRMED", startsAt: { gte: from }, endsAt: { lt: now } },
    });
  }
  return db.appointment.count({
    where: {
      studioId,
      clientId,
      startsAt: { gte: from },
      OR: [{ status: "COMPLETED" }, { status: "CONFIRMED", endsAt: { lt: now } }],
    },
  });
}

function prizeCode() {
  // No 0/O or 1/I: she may read it out loud at the counter.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  return "PREMIO-" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Issues one prize: the coupon or the class first, then the record of it. */
async function issue(
  studio: { id: string; vertical: Vertical; locale: string },
  program: LoyaltyProgram,
  clientId: string,
  seq: number,
  now: Date,
) {
  let kind: LoyaltyRewardKind = program.rewardKind;
  let label = rewardLabel(program, studio.vertical, studio.locale);

  return db.$transaction(async (tx) => {
    let couponId: string | null = null;
    let couponCode: string | null = null;
    let studentPackId: string | null = null;

    if (kind === "DISCOUNT" && program.percentOff) {
      const coupon = await tx.coupon.create({
        data: {
          studioId: studio.id,
          code: prizeCode(),
          percentOff: program.percentOff,
          singleUse: true,
          validFrom: now,
          validUntil: new Date(now.getTime() + COUPON_DAYS * DAY),
        },
      });
      couponId = coupon.id;
      couponCode = coupon.code;
    } else if (kind === "CREDIT") {
      // Onto the pack she is using, if she has one with credits; otherwise a
      // one-class pack of its own.
      const current = await tx.studentPack.findFirst({
        where: { studioId: studio.id, studentId: clientId, status: "ACTIVE", isUnlimited: false, expiresAt: { gt: now } },
        orderBy: { expiresAt: "asc" },
      });
      if (current) {
        await tx.studentPack.update({ where: { id: current.id }, data: { creditsTotal: { increment: 1 } } });
        studentPackId = current.id;
      } else {
        const pack = await tx.classPack.findFirst({
          where: { studioId: studio.id },
          orderBy: [{ isActive: "desc" }, { isUnlimited: "asc" }, { credits: "asc" }],
        });
        if (pack) {
          const created = await tx.studentPack.create({
            data: {
              studioId: studio.id,
              studentId: clientId,
              packId: pack.id,
              creditsTotal: 1,
              status: "ACTIVE",
              startsAt: now,
              expiresAt: new Date(now.getTime() + CREDIT_DAYS * DAY),
            },
          });
          studentPackId = created.id;
        } else {
          // No pack to put a class on: the business hands it over instead.
          kind = "GIFT";
        }
      }
    } else if (kind === "DISCOUNT") {
      kind = "GIFT";
      label = rewardLabel({ ...program, rewardKind: "GIFT" }, studio.vertical, studio.locale);
    }

    return tx.loyaltyReward.create({
      data: {
        studioId: studio.id,
        clientId,
        seq,
        stamps: program.stampsNeeded,
        kind,
        label,
        couponId,
        couponCode,
        studentPackId,
        // Classes and coupons are already in her hands.
        deliveredAt: kind === "GIFT" ? null : now,
      },
    });
  });
}

/**
 * Her card as it stands, issuing any prize she has just earned. Null when the
 * business has no card switched on.
 */
export async function syncLoyalty(studioId: string, clientId: string, now = new Date()): Promise<LoyaltyCard | null> {
  const program = await db.loyaltyProgram.findUnique({
    where: { studioId },
    include: { studio: { select: { id: true, vertical: true, verticals: true, locale: true, extras: true } } },
  });
  if (!program || !program.isActive || program.stampsNeeded < 1) return null;
  // The "loyalty" flag switched off: no card anywhere, and no prizes issued.
  if (!(await isOn(program.studio, "loyalty"))) return null;
  // A business with more than one product (flag on) counts a visit to any of them.
  const kinds = (await isMixedNow(program.studio)) ? studioVerticals(program.studio) : [program.studio.vertical];
  const { studio: { extras: _extras, verticals: _verticals, ...studio }, ...rule } = program;

  const [visits, rewards] = await Promise.all([
    Promise.all(kinds.map((k) => countVisits(studioId, k, clientId, program.countsFrom, now))).then((n) => n.reduce((a, b) => a + b, 0)),
    db.loyaltyReward.findMany({ where: { studioId, clientId }, orderBy: { seq: "asc" } }),
  ]);
  let used = rewards.reduce((sum, r) => sum + r.stamps, 0);
  const fresh: LoyaltyReward[] = [];
  let raced = false;
  // A handful at most per sync: a rule changed to "every 1" must not loop forever.
  while (visits - used >= rule.stampsNeeded && fresh.length < 5) {
    const seq = rewards.length + fresh.length + 1;
    try {
      fresh.push(await issue(studio, rule, clientId, seq, now));
    } catch (error) {
      // Someone else issued this one a moment ago: theirs stands.
      if ((error as { code?: string }).code === "P2002") {
        raced = true;
        break;
      }
      throw error;
    }
    used += rule.stampsNeeded;
  }

  const all = fresh.length || raced ? await db.loyaltyReward.findMany({ where: { studioId, clientId }, orderBy: { seq: "asc" } }) : rewards;
  const usedNow = all.reduce((sum, r) => sum + r.stamps, 0);
  return {
    program: rule,
    stamps: Math.max(0, Math.min(rule.stampsNeeded, visits - usedNow)),
    needed: rule.stampsNeeded,
    visits,
    rewards: all,
    fresh,
  };
}

/** Called after a visit is marked; never lets a prize problem break the marking. */
export async function syncLoyaltyQuietly(studioId: string, clientId: string | null | undefined) {
  if (!clientId) return;
  await syncLoyalty(studioId, clientId).catch((error) => console.error("[loyalty] sync failed", error));
}
