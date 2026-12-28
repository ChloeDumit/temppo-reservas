import type { Plan } from "@/generated/prisma/enums";
import { BEAUTY_PLANS, coursesIncluded, PAID_EXTRAS, PLATFORM_MP_FEE_BPS, WA_PACK, type BeautyPlan, type PaidExtraKey } from "@/lib/brand/pricing";
import type { PaidPlan } from "./plans";

/*
  What a Temppo Beauty studio owes, and when — the rules from
  docs/plan-cobros.md, pure so they can be checked on their own:

  - after the trial, the plan she chose; if none, Equipo with more than one
    professional and Independiente with one;
  - launch pricing for the first studios, for a year;
  - a bigger plan applies at once, a smaller one from the next payment;
  - reminders three days before the due date, on the day, and three days
    late. Never more, and nothing is cut off: suspending stays a person's call.
*/

const DAY = 86_400_000;

export const BEAUTY_PLAN_ORDER: PaidPlan[] = ["ESSENTIAL", "STUDIO", "NETWORK"];

const KEY_FOR: Record<PaidPlan, BeautyPlan["key"]> = { ESSENTIAL: "solo", STUDIO: "team", NETWORK: "salon" };

export const BEAUTY_PLAN_NAMES: Record<PaidPlan, string> = {
  ESSENTIAL: "Independiente",
  STUDIO: "Equipo",
  NETWORK: "Salón",
};

export function beautyPlan(plan: PaidPlan): BeautyPlan & { plan: PaidPlan; name: string } {
  return { ...BEAUTY_PLANS.find((p) => p.key === KEY_FOR[plan])!, plan, name: BEAUTY_PLAN_NAMES[plan] };
}

/** A month of the plan, in cents of UYU. */
export function beautyPriceCents(plan: PaidPlan, launch: boolean) {
  const p = beautyPlan(plan);
  return (launch ? p.launchPriceUyu : p.priceUyu) * 100;
}

export const WA_PACK_CENTS = WA_PACK.priceUyu * 100;

/** Whether her plan already includes this extra, so it is never charged on top. */
export function extraIncluded(key: PaidExtraKey, plan: string) {
  return key === "courses" && coursesIncluded(plan) !== 0;
}

/** The paid extras a business pays for, each with its monthly price in cents: on, and not in her plan. */
export function paidExtras(extras: readonly string[], plan: string) {
  return (Object.keys(PAID_EXTRAS) as PaidExtraKey[])
    .filter((key) => extras.includes(key) && !extraIncluded(key, plan))
    .map((key) => ({ key, name: PAID_EXTRAS[key].label, cents: PAID_EXTRAS[key].priceUyu * 100 }));
}

/** A month for her: the plan plus every paid extra it does not include. */
export function beautyMonthlyCents(plan: PaidPlan, launch: boolean, extras: readonly string[]) {
  return beautyPriceCents(plan, launch) + paidExtras(extras, plan).reduce((sum, e) => sum + e.cents, 0);
}

/**
 * What she pays by Mercado Pago so that, once it takes its fee, the price is
 * left whole. Rounded up to a whole peso. By transfer she pays the price itself.
 */
export function withMpFee(cents: number) {
  return Math.ceil((cents * 10_000) / (10_000 - PLATFORM_MP_FEE_BPS) / 100) * 100;
}

/** Without a choice, the trial ends on the plan that fits her team. */
export function defaultPlanAfterTrial(professionals: number): PaidPlan {
  return professionals > 1 ? "STUDIO" : "ESSENTIAL";
}

export function isUpgrade(from: Plan, to: PaidPlan) {
  if (from === "TRIAL") return false;
  return BEAUTY_PLAN_ORDER.indexOf(to) > BEAUTY_PLAN_ORDER.indexOf(from);
}

/** Why she cannot move to this plan as she is today, or null. */
export function planLimitProblem(plan: PaidPlan, usage: { professionals: number; locations: number }): string | null {
  const p = beautyPlan(plan);
  if (p.professionals !== null && usage.professionals > p.professionals) {
    return `Tenés ${usage.professionals} profesionales cargados: el plan ${p.name} incluye ${p.professionals === 1 ? "1" : `hasta ${p.professionals}`}.`;
  }
  if (p.locations !== null && usage.locations > p.locations) {
    return `Tenés ${usage.locations} sucursales: el plan ${p.name} incluye ${p.locations}.`;
  }
  return null;
}

export type BillingStudio = {
  plan: Plan;
  nextPlan: Plan | null;
  trialEndsAt: Date | null;
  suspendedAt: Date | null;
};

export type BillingSubscription = {
  status: string;
  provider: string | null;
  currentPeriodEnd: Date | null;
  autoDebitAuthorizedAt?: Date | null;
} | null;

/**
 * The plan she is actually on for her team: the one she chose, or the
 * smallest bigger one her professionals and sucursales fit in. A downgrade
 * chosen with one professional does not hold once she has invited more.
 */
export function fitPlan(plan: PaidPlan, usage: { professionals: number; locations: number }): PaidPlan {
  const from = BEAUTY_PLAN_ORDER.indexOf(plan);
  return BEAUTY_PLAN_ORDER.slice(from).find((p) => !planLimitProblem(p, usage)) ?? "NETWORK";
}

/** What she pays for next: the plan the next payment buys. */
export function planToBill(studio: Pick<BillingStudio, "plan" | "nextPlan">, professionals: number): PaidPlan {
  if (studio.nextPlan && studio.nextPlan !== "TRIAL") return studio.nextPlan;
  if (studio.plan !== "TRIAL") return studio.plan;
  return defaultPlanAfterTrial(professionals);
}

/** How long after the due date a missing auto-debit charge stops being "on its way". */
export const AUTO_DEBIT_GRACE_MS = 2 * DAY;

/**
 * True while a Mercado Pago auto-debit is charging her by itself: Mercado Pago
 * confirmed her card, and no due date has gone by without a charge. Starting
 * the flow, or a payment recorded by hand, is not enough; and once a charge is
 * late she is reminded and offered other ways to pay, like anyone else.
 */
export function onAutoDebit(subscription: BillingSubscription, now: Date = new Date()) {
  if (!subscription?.provider || !subscription.autoDebitAuthorizedAt || subscription.status === "CANCELLED") return false;
  const end = subscription.currentPeriodEnd;
  return !end || end.getTime() + AUTO_DEBIT_GRACE_MS > now.getTime();
}

/** She started an auto-debit that Mercado Pago never confirmed. */
export function autoDebitUnconfirmed(subscription: (BillingSubscription & { providerRef?: string | null }) | null) {
  return Boolean(subscription?.providerRef && !subscription.autoDebitAuthorizedAt && subscription.status !== "CANCELLED");
}

/** When her first automatic charge should run: her due date, or now if it is already past. */
export function autoDebitStart(dueAt: Date | null, now: Date = new Date()) {
  return dueAt && dueAt.getTime() > now.getTime() + 60 * 60 * 1000 ? dueAt : null;
}

/** When the next payment is due: the end of the trial, or of the month paid. */
export function dueDate(studio: BillingStudio, subscription: BillingSubscription): Date | null {
  if (studio.plan === "TRIAL") return studio.trialEndsAt;
  return subscription?.currentPeriodEnd ?? null;
}

export type ReminderStage = 1 | 2 | 3;

/**
 * Reminders began on 10 November 2026. A trial or month that ended before
 * then gets none — those studios are followed up by hand from the console —
 * so the first sweep does not greet them with a late notice.
 */
export const REMINDERS_FROM = new Date("2026-11-10T03:00:00Z");

/**
 * Which reminder is due now, or null: 1 from three days before, 2 from the
 * due date, 3 from three days after. Stages already sent for this date are
 * skipped, and a later one replaces an earlier one never sent (a studio found
 * late gets the late notice, not three at once).
 */
export function reminderDue(
  studio: BillingStudio & { billingRemindedFor: Date | null; billingReminderStage: number },
  subscription: BillingSubscription,
  now: Date,
  from: Date = REMINDERS_FROM,
): { stage: ReminderStage; dueAt: Date } | null {
  if (studio.suspendedAt || onAutoDebit(subscription, now)) return null;
  const dueAt = dueDate(studio, subscription);
  if (!dueAt || dueAt < from) return null;

  const left = dueAt.getTime() - now.getTime();
  const stage: ReminderStage | 0 = left <= -3 * DAY ? 3 : left <= 0 ? 2 : left <= 3 * DAY ? 1 : 0;
  if (!stage) return null;
  // Long gone: nobody wants a reminder about a month ago.
  if (left < -30 * DAY) return null;

  const sent = studio.billingRemindedFor?.getTime() === dueAt.getTime() ? studio.billingReminderStage : 0;
  return stage > sent ? { stage, dueAt } : null;
}

export function daysLeft(dueAt: Date, now: Date) {
  return Math.ceil((dueAt.getTime() - now.getTime()) / DAY);
}
