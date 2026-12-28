import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/components/app/icon";
import { buttonClass } from "@/components/ui/button";
import { whatsappLink } from "@/lib/payment-code";
import { BEAUTY_PLANS, coursesIncluded, LAUNCH_LOCK_MONTHS, LAUNCH_SPOTS, PAID_EXTRAS, WA_AUTO_LIVE, WA_PACK } from "@/lib/brand/pricing";
import { cn } from "@/lib/cn";
import { DayBoard } from "./day-board";
import { BookingDemo } from "./booking-demo";
import { NoShowCalculator } from "./no-show-calculator";
import { LandingFooter, LandingHeader, Section, Eyebrow, H2, bigCta } from "./parts";
import { TESTIMONIALS } from "./testimonials";
import { money } from "./rubros";

/** The stored plan behind each landing card, for what it includes. */
const PLAN_ENUM = { solo: "ESSENTIAL", team: "STUDIO", salon: "NETWORK" } as const;

const REGISTER = "/register?tipo=turnos";

/**
 * Temppo for businesses that work with turnos: nails, hair, barbers,
 * lashes, massage, practices. Led by what sets Temppo apart (the seña, the
 * team and the money): the day board in the hero, what it does, the booking
 * page to try, what a seña gets back, then prices.
 */
export async function TurnosLanding() {
  const t = await getTranslations("turnos");
  const cheapest = BEAUTY_PLANS[0];

  const features = [
    { icon: "wallet", title: t("f1Title"), body: t("f1Body"), tone: "bg-sun text-ink" },
    { icon: "users", title: t("f2Title"), body: t("f2Body"), tone: "bg-accent text-white" },
    { icon: "plus", title: t("f3Title"), body: t("f3Body"), tone: "bg-cocoa text-paper" },
    { icon: "alert", title: t("f4Title"), body: t("f4Body"), tone: "bg-money text-white" },
    { icon: "repeat", title: t("f5Title"), body: t("f5Body"), tone: "bg-accent text-white" },
    { icon: "tag", title: t("f6Title"), body: t("f6Body"), tone: "bg-sun text-ink" },
  ];
  const faq = [1, 2, 3, 4, 5, 6].map((n) => ({ q: t(`faq${n}Q`), a: t(`faq${n}A`) }));

  const phone = process.env.BEAUTY_WHATSAPP || process.env.TEMPPO_WHATSAPP;
  const whatsapp = phone ? whatsappLink(phone, t("whatsappMessage")) : null;
  const showPlaceholders = process.env.NODE_ENV !== "production";
  const testimonials = TESTIMONIALS.filter((x) => x.quote || showPlaceholders);

  return (
    <div className="landing min-h-dvh overflow-x-clip">
      <LandingHeader registerHref={REGISTER} pricesHref="#precios" />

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
                <Link href={REGISTER} className={bigCta}>
                  {t("cta")}
                </Link>
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pressable inline-flex min-h-12 items-center justify-center rounded-full border border-line-strong bg-surface px-6 font-semibold text-ink sm:hover:border-ink"
                  >
                    {t("whatsapp")}
                  </a>
                )}
              </div>
              <p className="mt-4 text-sm text-muted">{t("trialNote")}</p>
            </div>
            <DayBoard />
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

        {/* ----------------------------------------------------------- demo */}
        <Section tone="sunken" id="probalo">
          <Eyebrow>{t("demoEyebrow")}</Eyebrow>
          <H2 className="mt-3">{t("demoTitle")}</H2>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">{t("demoSubtitle")}</p>
          <div className="mt-10">
            <BookingDemo />
          </div>
        </Section>

        {/* ----------------------------------------------------- calculator */}
        <Section>
          <Eyebrow>{t("calcEyebrow")}</Eyebrow>
          <H2 className="mt-3">{t("calcTitle")}</H2>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">{t("calcSubtitle")}</p>
          <div className="mt-10">
            <NoShowCalculator planPrice={cheapest.launchPriceUyu} />
          </div>
        </Section>

        {/* ------------------------------------------------------- clients */}
        {testimonials.length > 0 && (
          <Section tone="sunken">
            <Eyebrow>{t("clientsEyebrow")}</Eyebrow>
            <H2 className="mt-3">{t("clientsTitle")}</H2>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {testimonials.map((x) => (
                <figure key={x.business} className="flex flex-col rounded-[var(--radius-xl)] border border-line bg-surface p-6 shadow-[var(--shadow-soft)] sm:p-8">
                  <span className="font-display text-6xl font-extrabold leading-none text-accent" aria-hidden>“</span>
                  {x.quote ? (
                    <blockquote className="mt-2 flex-1 text-xl leading-snug">{x.quote}</blockquote>
                  ) : (
                    <blockquote className="mt-2 flex-1 rounded-xl border-2 border-dashed border-accent/40 p-4 text-[15px] text-accent-hover">
                      {t("quotePending", { business: x.business })}
                    </blockquote>
                  )}
                  <figcaption className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <span>
                      <span className="block font-display text-lg font-bold">{x.business}</span>
                      {(x.person || x.rubro) && (
                        <span className="block text-sm text-muted">{[x.person, x.rubro].filter(Boolean).join(" · ")}</span>
                      )}
                    </span>
                    {x.slug && (
                      <Link href={`/b/${x.slug}`} className="text-sm font-semibold text-accent-hover underline underline-offset-4">
                        {t("seePage")}
                      </Link>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
          </Section>
        )}

        {/* --------------------------------------------------------- prices */}
        <Section id="precios">
          <Eyebrow>{t("pricesEyebrow")}</Eyebrow>
          <H2 className="mt-3">{t("pricesTitle")}</H2>
          <p className="mt-4 max-w-xl text-lg text-ink-soft">{t("pricesSubtitle")}</p>
          <p className="mt-5 inline-block rounded-full bg-sun px-4 py-1.5 text-sm font-bold text-ink">
            {t("launchBadge", { spots: LAUNCH_SPOTS, months: LAUNCH_LOCK_MONTHS })}
          </p>

          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {BEAUTY_PLANS.map((plan) => {
              const featured = plan.key === "team";
              const perDay = Math.round(plan.launchPriceUyu / 30);
              return (
                <article
                  key={plan.key}
                  className={cn(
                    "flex flex-col rounded-[var(--radius-xl)] p-6 sm:p-7",
                    featured ? "bg-cocoa text-paper shadow-[var(--shadow-lift)]" : "border border-line bg-surface",
                  )}
                >
                  <p className={cn("text-xs font-bold uppercase tracking-widest", featured ? "text-sun" : "text-muted")}>
                    {t(`plan_${plan.key}_tag`)}
                  </p>
                  <h3 className="mt-2 font-display text-2xl font-extrabold">{t(`plan_${plan.key}_name`)}</h3>
                  <p className={cn("mt-4 text-sm line-through tabular-nums", featured ? "text-paper/50" : "text-muted")}>
                    {money(plan.priceUyu)}
                  </p>
                  <p className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="font-display text-5xl font-extrabold tabular-nums">{money(plan.launchPriceUyu)}</span>
                    <span className={cn("text-sm", featured ? "text-paper/60" : "text-muted")}>{t("perMonth")}</span>
                  </p>
                  <p className={cn("mt-1 whitespace-nowrap text-sm font-semibold", featured ? "text-sun" : "text-accent-hover")}>
                    {t("perDay", { amount: money(perDay) })}
                  </p>
                  <ul className={cn("mt-6 flex-1 space-y-2.5 text-[15px]", featured ? "text-paper/85" : "text-ink-soft")}>
                    <PlanLine featured={featured} strong>{t("depositEvery")}</PlanLine>
                    <PlanLine featured={featured}>
                      {plan.professionals === null ? t("unlimitedPros") : t("pros", { count: plan.professionals })}
                    </PlanLine>
                    <PlanLine featured={featured}>{plan.locations === null ? t("manyLocations") : t("oneLocation")}</PlanLine>
                    <PlanLine featured={featured}>
                      {plan.waQuota > 0 ? t("waAuto", { count: plan.waQuota }) : t("waManual")}
                    </PlanLine>
                    {plan.waQuota === 0 && (
                      <PlanLine featured={featured} plus>
                        {t("waAddOn", { count: WA_PACK.messages, price: WA_PACK.priceUyu })}
                      </PlanLine>
                    )}
                    {plan.professionals !== 1 && <PlanLine featured={featured}>{t("earningsLine")}</PlanLine>}
                    {coursesIncluded(PLAN_ENUM[plan.key]) !== 0 && (
                      <PlanLine featured={featured}>
                        {coursesIncluded(PLAN_ENUM[plan.key]) === null ? t("coursesLineUnlimited") : t("coursesLineOne")}
                      </PlanLine>
                    )}
                  </ul>
                  <Link href={REGISTER} className={buttonClass("primary", "md", "mt-7 w-full font-bold")}>
                    {t("cta")}
                  </Link>
                </article>
              );
            })}
          </div>

          <div className="mt-6 rounded-[var(--radius-xl)] bg-sunken p-6">
            <p className="font-display text-lg font-bold">{t("everyPlan")}</p>
            <ul className="mt-3 grid gap-x-6 gap-y-2 text-[15px] text-ink-soft sm:grid-cols-2 lg:grid-cols-3">
              {["inc1", "inc2", "inc3", "inc4", "inc5", "inc6"].map((k) => (
                <li key={k} className="flex gap-2">
                  <Icon name="check" className="mt-1 size-4 shrink-0 text-money" />
                  {t(k)}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">
              {t(WA_AUTO_LIVE ? "pricesNote" : "pricesNoteSoon", { packMessages: WA_PACK.messages, packPrice: WA_PACK.priceUyu })}
            </p>
          </div>

          {/* Extras: paid apart, on top of any plan. */}
          <div className="mt-4 rounded-[var(--radius-xl)] border border-line bg-surface p-6">
            <p className="text-xs font-bold uppercase tracking-widest text-accent-hover">{t("extrasTitle")}</p>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="font-display text-lg font-bold">{t("coursesExtraTitle")}</p>
              <p className="whitespace-nowrap font-display text-lg font-bold tabular-nums">
                {money(PAID_EXTRAS.courses.priceUyu)} <span className="text-sm font-normal text-muted">{t("perMonth")}</span>
              </p>
            </div>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-soft">{t("coursesExtraBody")}</p>
            <p className="mt-2 text-sm font-medium text-ink">{t("coursesExtraIncluded")}</p>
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
          <H2>{t("faqTitle")}</H2>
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
          <Link href={REGISTER} className={`${bigCta} mt-8`}>
            {t("cta")}
          </Link>
        </Section>
      </main>

      <LandingFooter />
    </div>
  );
}

function PlanLine({ children, featured, strong, plus }: { children: React.ReactNode; featured: boolean; strong?: boolean; plus?: boolean }) {
  return (
    <li className={cn("flex gap-2", strong && (featured ? "font-semibold text-paper" : "font-semibold text-ink"))}>
      <Icon
        name={plus ? "plus" : "check"}
        className={cn("mt-1 size-4 shrink-0", featured ? "text-sun" : "text-accent")}
      />
      <span>{children}</span>
    </li>
  );
}
