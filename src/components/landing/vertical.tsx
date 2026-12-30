import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/components/app/icon";
import { buttonClass } from "@/components/ui/button";
import { whatsappLink } from "@/lib/payment-code";
import { PAID_PLANS, PLAN_LAUNCH_PRICE_CENTS, PLATFORM_CURRENCY } from "@/lib/billing/plans";
import { LAUNCH_LOCK_MONTHS, LAUNCH_SPOTS } from "@/lib/brand/pricing";
import { listedPlanPrices } from "@/lib/billing";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { LandingFooter, LandingHeader, Section, Eyebrow, H2, bigCta } from "./parts";
import { ClassWeek, CourtDay } from "./vertical-boards";

type Kind = "clases" | "canchas";

const ICONS: Record<Kind, string[]> = {
  clases: ["ticket", "repeat", "users", "scan", "spark", "wallet"],
  canchas: ["chart", "wallet", "court", "clock", "share", "grid"],
};
const TONES = ["bg-sun text-ink", "bg-accent text-white", "bg-cocoa text-paper", "bg-money text-white", "bg-accent text-white", "bg-sun text-ink"];

/**
 * Temppo for class studios (/clases) and for courts and halls (/canchas):
 * the turnos landing's layout, in each audience's words. The hero shows the
 * owner's week or evening; then what Temppo does, how the link works,
 * prices from the same price list as always, setup help and the FAQ.
 */
export async function VerticalLanding({ kind }: { kind: Kind }) {
  const t = await getTranslations(kind);
  const tm = await getTranslations("marketing");
  const tb = await getTranslations("billing");
  const locale = await getLocale();
  const register = `/register?tipo=${kind}`;

  const features = ICONS[kind].map((icon, i) => ({ icon, title: t(`f${i + 1}Title`), body: t(`f${i + 1}Body`), tone: TONES[i] }));
  const steps = [1, 2, 3].map((n) => ({ title: t(`step${n}Title`), body: t(`step${n}Body`) }));
  const faq = [1, 2, 3, 4, 5].map((n) => ({ q: t(`faq${n}Q`), a: t(`faq${n}A`) }));

  /* The price list is the one in the PlanPrice table; each plan says what it
     covers in this audience's unit (students, or courts and halls). */
  const prices = await listedPlanPrices();
  const limitKey = kind === "clases" ? "Classes" : "Venues";
  const tiers = PAID_PLANS.map((plan) => {
    const key = plan === "ESSENTIAL" ? "essential" : plan === "STUDIO" ? "studio" : "network";
    return {
      plan,
      name: tb(`plan.${plan}`),
      price: formatMoney(prices[plan], PLATFORM_CURRENCY, locale),
      launchPrice: formatMoney(PLAN_LAUNCH_PRICE_CENTS[plan], PLATFORM_CURRENCY, locale),
      featured: plan === "STUDIO",
      limits: [
        { label: tm(`limit${limitKey}`), value: tm(`${key}${limitKey}`) },
        { label: tm("limitLocations"), value: tm(`${key}Locations`) },
      ],
    };
  });

  const phone = process.env.TEMPPO_WHATSAPP;
  const whatsapp = phone ? whatsappLink(phone, t("whatsappMessage")) : null;

  return (
    <div className={cn("landing min-h-dvh overflow-x-clip", kind)}>
      <LandingHeader registerHref={register} pricesHref="#precios" />

      <main>
        {/* ----------------------------------------------------------- hero */}
        <section className="bg-blush">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-8 sm:pb-28 sm:pt-14 md:grid-cols-[1.05fr_1fr]">
            <div className="min-w-0">
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-accent-hover">{t("eyebrow")}</p>
              <h1 className="mt-4 text-balance text-[2.6rem] font-extrabold leading-[1.04] sm:text-6xl lg:text-7xl">
                {t("titleA")}{" "}
                <span className="relative whitespace-nowrap text-accent">
                  {t("titleB")}
                  <svg className="absolute -bottom-1 left-0 h-2.5 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden>
                    <path d="M2 9 C 50 2, 150 2, 198 8" stroke="var(--color-sun)" strokeWidth="5" fill="none" strokeLinecap="round" />
                  </svg>
                </span>{" "}
                {t("titleC")}
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">{t("subtitle")}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href={register} className={bigCta}>
                  {t("cta")}
                </Link>
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pressable inline-flex min-h-12 items-center justify-center rounded-full border border-line-strong bg-surface px-6 font-semibold text-ink sm:hover:border-ink"
                  >
                    {tm("whatsapp")}
                  </a>
                )}
              </div>
              <p className="mt-4 text-sm text-muted">{t("trialNote")}</p>
            </div>
            {kind === "clases" ? <ClassWeek /> : <CourtDay />}
          </div>
        </section>

        {/* ------------------------------------------------------- features */}
        <Section>
          <H2>{t("featuresTitle")}</H2>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-[var(--radius-xl)] border border-line bg-surface p-6 shadow-[var(--shadow-soft)]">
                <span className={cn("flex size-12 items-center justify-center rounded-2xl", f.tone)}>
                  <Icon name={f.icon} className="size-6" />
                </span>
                <p className="mt-4 font-display text-xl font-bold">{f.title}</p>
                <p className="mt-2 leading-relaxed text-ink-soft">{f.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ---------------------------------------------------------- steps */}
        <Section tone="sunken">
          <Eyebrow>{t("stepsEyebrow")}</Eyebrow>
          <H2 className="mt-3">{t("stepsTitle")}</H2>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-[var(--radius-xl)] bg-surface p-6 shadow-[var(--shadow-soft)]">
                <span className="flex size-10 items-center justify-center rounded-full bg-accent font-display text-lg font-extrabold text-white">{i + 1}</span>
                <p className="mt-4 font-display text-xl font-bold">{s.title}</p>
                <p className="mt-2 leading-relaxed text-ink-soft">{s.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* --------------------------------------------------------- prices */}
        <Section id="precios">
          <Eyebrow>{t("pricesEyebrow")}</Eyebrow>
          <H2 className="mt-3">{t("pricesTitle")}</H2>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">{t("pricesSubtitle")}</p>
          <p className="mt-5 inline-block rounded-full bg-sun px-4 py-1.5 text-sm font-bold text-ink">
            {tm("launchBadge", { spots: LAUNCH_SPOTS, months: LAUNCH_LOCK_MONTHS })}
          </p>
          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {tiers.map((tier) => (
              <article
                key={tier.plan}
                className={cn(
                  "flex flex-col rounded-[var(--radius-xl)] p-6 sm:p-7",
                  tier.featured ? "bg-cocoa text-paper shadow-[var(--shadow-lift)]" : "border border-line bg-surface",
                )}
              >
                <p className={cn("text-xs font-bold uppercase tracking-widest", tier.featured ? "text-sun" : "text-muted")}>
                  {tier.featured ? tm("mostChosen") : "\u00a0"}
                </p>
                <h3 className="mt-2 font-display text-2xl font-extrabold">{tier.name}</h3>
                <p className={cn("mt-4 text-sm line-through tabular-nums", tier.featured ? "text-paper/50" : "text-muted")}>{tier.price}</p>
                <p className="flex items-baseline gap-1.5 whitespace-nowrap">
                  <span className="font-display text-5xl font-extrabold tabular-nums">{tier.launchPrice}</span>
                  <span className={cn("text-sm", tier.featured ? "text-paper/60" : "text-muted")}>{t("perMonth")}</span>
                </p>
                <dl className={cn("mt-6 flex-1 space-y-2.5 text-[15px]", tier.featured ? "text-paper/85" : "text-ink-soft")}>
                  {tier.limits.map((l) => (
                    <div key={l.label} className="flex justify-between gap-3 border-b border-current/10 pb-2.5">
                      <dt>{l.label}</dt>
                      <dd className={cn("font-semibold", tier.featured ? "text-paper" : "text-ink")}>{l.value}</dd>
                    </div>
                  ))}
                </dl>
                <Link href={register} className={buttonClass("primary", "md", "mt-7 w-full font-bold")}>
                  {t("cta")}
                </Link>
              </article>
            ))}
          </div>
          <div className="mt-6 rounded-[var(--radius-xl)] bg-sunken p-6">
            <p className="font-display text-lg font-bold">{tm("priceEverything")}</p>
            <p className="mt-2 text-[15px] text-ink-soft">{tm("pricesBody")}</p>
            <p className="mt-1 text-sm text-muted">{tm("priceAnnual")}</p>
          </div>
        </Section>

        {/* ---------------------------------------------------------- setup */}
        <Section tone="accent">
          <div className="grid items-center gap-8 md:grid-cols-[1.3fr_1fr]">
            <div>
              <H2 className="text-white">{t("setupTitle")}</H2>
              <p className="mt-4 max-w-xl text-lg text-white/85">{t("setupBody")}</p>
            </div>
            <ul className="space-y-3">
              {[t("setup1"), t("setup2"), t("setup3")].map((s) => (
                <li key={s} className="flex gap-3 rounded-2xl bg-white/12 p-4 text-[15px] font-medium">
                  <Icon name="check" className="mt-0.5 size-5 shrink-0" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </Section>

        {/* ------------------------------------------------------------ faq */}
        <Section tone="sunken" className="max-w-3xl">
          <H2>{tm("faqTitle")}</H2>
          <div className="mt-8 divide-y divide-line-strong border-y border-line-strong">
            {faq.map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-lg font-semibold">
                  {item.q}
                  <Icon name="plus" className="mt-1 size-5 shrink-0 text-accent transition-transform group-open:rotate-45" />
                </summary>
                <p className="mt-3 leading-relaxed text-ink-soft">{item.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* ---------------------------------------------------------- close */}
        <Section tone="ink" className="text-center">
          <h2 className="mx-auto max-w-3xl text-balance text-4xl font-extrabold leading-[1.02] sm:text-6xl">{t("closeTitle")}</h2>
          <p className="mx-auto mt-4 max-w-md text-lg text-paper/70">{t("trialNote")}</p>
          <Link href={register} className={`${bigCta} mt-8`}>
            {t("cta")}
          </Link>
        </Section>
      </main>

      <LandingFooter />
    </div>
  );
}
