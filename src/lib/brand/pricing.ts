/**
 * What Temppo Beauty costs, as shown on its landing page. Monthly, in pesos
 * uruguayos. The plans differ in how many professionals and locations they
 * cover and in how many automatic WhatsApp messages they include — the one
 * feature that costs us per use (Meta charges about US$0.011 per message to
 * Uruguay). Never by number of clients: that would charge a studio more just
 * for doing well.
 *
 * Launch pricing: the first LAUNCH_SPOTS studios keep `launchPriceUyu` for
 * LAUNCH_LOCK_MONTHS; `priceUyu` is the regular price, shown crossed out.
 *
 * Display only for now: studios are not billed through the app yet (see
 * BILLING_UI_ENABLED), and the limits below are not enforced.
 */
export type BeautyPlan = {
  key: "solo" | "team" | "salon";
  priceUyu: number;
  launchPriceUyu: number;
  /** null = unlimited */
  professionals: number | null;
  locations: number | null;
  /** Automatic WhatsApp messages a month. 0 = only the manual wa.me button, plus WA_PACK if she wants them. */
  waQuota: number;
};

export const BEAUTY_PLANS: BeautyPlan[] = [
  { key: "solo", priceUyu: 790, launchPriceUyu: 490, professionals: 1, locations: 1, waQuota: 0 },
  { key: "team", priceUyu: 1390, launchPriceUyu: 890, professionals: 4, locations: 1, waQuota: 500 },
  { key: "salon", priceUyu: 2490, launchPriceUyu: 1590, professionals: null, locations: null, waQuota: 800 },
];

/**
 * What Mercado Pago keeps from a payment to us, money available at once:
 * 5,99 % + IVA (22 %) = 7,31 % in Uruguay. Paid by Mercado Pago, it is added
 * on top so the plan nets its price; by transfer there is nothing to add.
 */
export const PLATFORM_MP_FEE_BPS = 731;

export const LAUNCH_SPOTS = 50;
export const LAUNCH_LOCK_MONTHS = 12;

/**
 * Whether automatic WhatsApp actually sends. On since the templates were
 * approved in Meta (October 2026): the landing sells it, and a new Beauty
 * trial starts with it on and BEAUTY_TRIAL_WA_QUOTA messages. Set it back to
 * false to stop offering it; studios already on it keep sending.
 */
export const WA_AUTO_LIVE = true;

/**
 * An extra block of automatic WhatsApp messages, on any plan — Independiente
 * included, which has none of its own: she tops up as she uses them.
 */
export const WA_PACK = { messages: 200, priceUyu: 190 };

/**
 * Paid extras: a monthly amount on top of any plan, never included in one,
 * charged while the business has it chosen in the console (Studio.extras).
 */
export const PAID_EXTRAS = {
  courses: { label: "Cursos", priceUyu: 250 },
} as const;

export type PaidExtraKey = keyof typeof PAID_EXTRAS;

/**
 * Courses at a time each plan includes: Equipo one, Salón as many as she
 * wants, Independiente none (it buys the extra, which has no limit). The trial
 * runs on Equipo. Keyed by the stored Plan so the flag check needs no billing.
 */
const COURSES_INCLUDED: Record<string, number | null> = { TRIAL: 1, STUDIO: 1, NETWORK: null, ESSENTIAL: 0 };

/** Courses her plan includes at once: 0 none, null without limit. */
export function coursesIncluded(plan: string | null | undefined): number | null {
  return plan && plan in COURSES_INCLUDED ? COURSES_INCLUDED[plan] : 0;
}

/**
 * The trial runs on the middle plan, so a studio tries automatic WhatsApp
 * before choosing — with a small quota, since each message costs us. No
 * client cap: loading their real client list is what makes them stay.
 */
export const BEAUTY_TRIAL_DAYS = 30;
export const BEAUTY_TRIAL_PLAN: BeautyPlan["key"] = "team";
export const BEAUTY_TRIAL_WA_QUOTA = 50;
