import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Icon } from "@/components/app/icon";
import { cn } from "@/lib/cn";
import { LandingFooter, LandingHeader, Section, H2 } from "./parts";

/**
 * Temppo's front door: one brand, three ways in. Each door leads to the
 * landing written for that audience, in its own words.
 */
export async function HubLanding() {
  const t = await getTranslations("hub");

  const doors = [
    { href: "/turnos", icon: "calendar", name: t("doorTurnos"), who: t("doorTurnosWho"), body: t("doorTurnosBody"), tone: "bg-accent text-white", chip: "bg-white/20" },
    { href: "/clases", icon: "repeat", name: t("doorClases"), who: t("doorClasesWho"), body: t("doorClasesBody"), tone: "bg-clases text-white", chip: "bg-white/20" },
    { href: "/canchas", icon: "court", name: t("doorCanchas"), who: t("doorCanchasWho"), body: t("doorCanchasBody"), tone: "bg-money text-white", chip: "bg-white/20" },
  ];
  const stats = [
    { value: "0%", label: t("stat1") },
    { value: "24/7", label: t("stat2") },
    { value: t("stat3Value"), label: t("stat3") },
  ];
  const shared = [
    { icon: "share", title: t("s1Title"), body: t("s1Body") },
    { icon: "wallet", title: t("s2Title"), body: t("s2Body") },
    { icon: "bell", title: t("s3Title"), body: t("s3Body") },
    { icon: "phone", title: t("s4Title"), body: t("s4Body") },
  ];

  return (
    <div className="landing min-h-dvh overflow-x-clip">
      <LandingHeader />
      <main>
        <section className="bg-blush">
          <div className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:pb-24 sm:pt-16">
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-accent-hover">{t("eyebrow")}</p>
            <h1 className="mt-4 max-w-4xl text-balance text-[2.6rem] font-extrabold leading-[0.98] sm:text-6xl lg:text-7xl">
              {t("title")}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-soft">{t("subtitle")}</p>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {doors.map((d) => (
                <Link
                  key={d.href}
                  href={d.href}
                  className={cn("pressable group flex flex-col rounded-[var(--radius-xl)] p-6 sm:p-7", d.tone)}
                >
                  <span className={cn("flex size-12 items-center justify-center rounded-2xl", d.chip)}>
                    <Icon name={d.icon} className="size-6" />
                  </span>
                  <span className="mt-5 font-display text-2xl font-extrabold leading-tight">{d.name}</span>
                  <span className="mt-1 text-sm font-semibold opacity-80">{d.who}</span>
                  <span className="mt-3 flex-1 leading-relaxed opacity-90">{d.body}</span>
                  <span className="mt-6 inline-flex items-center gap-1 font-bold">
                    {t("doorCta")}
                    <Icon name="chevronRight" className="size-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="border-b border-line bg-surface">
          <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-line px-2 py-8 text-center sm:px-5">
            {stats.map((s) => (
              <div key={s.label} className="px-2">
                <p className="whitespace-nowrap font-display text-3xl font-extrabold text-accent sm:text-5xl">{s.value}</p>
                <p className="mt-1 text-xs leading-snug text-ink-soft sm:text-sm">{s.label}</p>
              </div>
            ))}
          </div>
        </section>

        <Section>
          <H2>{t("sharedTitle")}</H2>
          <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2">
            {shared.map((s) => (
              <div key={s.title} className="flex gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-hover">
                  <Icon name={s.icon} className="size-6" />
                </span>
                <div>
                  <p className="font-display text-xl font-bold">{s.title}</p>
                  <p className="mt-1 leading-relaxed text-ink-soft">{s.body}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section tone="accent" className="text-center">
          <h2 className="mx-auto max-w-3xl text-balance text-4xl font-extrabold leading-[1.02] text-white sm:text-6xl">{t("closeTitle")}</h2>
          <p className="mx-auto mt-4 max-w-md text-lg text-white/85">{t("closeBody")}</p>
          <Link href="/register" className="pressable mt-8 inline-flex min-h-13 items-center justify-center whitespace-nowrap rounded-full bg-white px-8 text-base font-bold text-ink sm:hover:bg-paper">
            {t("tryFree")}
          </Link>
        </Section>
      </main>
      <LandingFooter />
    </div>
  );
}
