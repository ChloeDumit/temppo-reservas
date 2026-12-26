import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { accentVars } from "@/lib/color";
import { mascotVars } from "@/components/brand";
import { BrandFooter } from "@/components/brand-footer";
import { StopAlerts } from "./stop-alerts";

// The token is a secret; keep it out of search engines and referrers.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/**
 * Where the "stop these" link in an email lands. It asks before stopping:
 * mail apps open links on their own to check them.
 */
export default async function AlertsPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("matchAlerts");
  const alert = await db.matchAlert.findUnique({ where: { token }, include: { studio: true } });

  return (
    <div
      className="accent-scope flex min-h-dvh flex-col"
      style={{ ...(alert ? accentVars(alert.studio.accentColor) : {}), ...mascotVars("VENUES") }}
    >
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-16 pt-8 sm:px-5">
        {alert && <h1 className="mb-6 text-center text-[28px] leading-tight">{alert.studio.name}</h1>}
        <section className="rounded-[var(--radius-lg)] bg-surface p-5 text-center shadow-[var(--shadow-soft)]">
          {alert ? (
            <StopAlerts
              token={token}
              copy={{ ask: t("stopAsk", { studio: alert.studio.name }), stop: t("stop"), stopped: t("stopped"), failed: t("error_generic") }}
            />
          ) : (
            <p className="text-sm text-ink-soft">{t("stopped")}</p>
          )}
        </section>
      </main>
      <BrandFooter />
    </div>
  );
}
