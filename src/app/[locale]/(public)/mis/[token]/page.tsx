import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { accentVars } from "@/lib/color";
import { formatTime } from "@/lib/dates";
import { manageTokenFor } from "@/lib/appointments/book";
import { clientLinkUrl, readClientLink, upcomingFor } from "@/lib/appointments/client-link";
import { waLink } from "@/lib/appointments/whatsapp-text";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { BrandFooter } from "@/components/brand-footer";
import { CopyButton } from "@/components/app/copy-button";

// The token is a secret; keep it out of search engines and referrers.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/** A client's upcoming bookings with one business. What each link shows: client-link.ts. */
export default async function UpcomingPage({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  setRequestLocale(locale);

  const link = readClientLink(token);
  const found = link && (await upcomingFor(link));
  if (!link || !found) notFound();
  const { studio, appointments } = found;
  const t = await getTranslations("upcoming");

  const contact = waLink(studio.whatsappNumber, t("hello", { studio: studio.name }));
  const part = (date: Date, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...opts, timeZone: studio.timezone }).format(date).replace(".", "");

  return (
    <div className="accent-scope flex min-h-dvh flex-col" style={accentVars(studio.accentColor)}>
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-16 pt-8">
        <header className="text-center">
          <p className="text-sm font-medium uppercase tracking-widest text-accent">{studio.name}</p>
          <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight">{t("title")}</h1>
          {appointments.length > 0 && <p className="mt-1 text-sm text-muted">{t("tapHint")}</p>}
        </header>

        {appointments.length === 0 ? (
          <p className="rounded-[var(--radius-lg)] border border-line bg-surface px-5 py-8 text-center text-ink-soft shadow-[var(--shadow-soft)]">
            {t("empty")}
          </p>
        ) : (
          <ul className="space-y-3">
            {appointments.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/m/${manageTokenFor(a.id)}?de=${token}`}
                  prefetch={false}
                  className="pressable flex overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface shadow-[var(--shadow-soft)]"
                >
                  <span className="flex w-20 shrink-0 flex-col items-center justify-center bg-accent py-3 text-white">
                    <span className="text-xs font-semibold uppercase tracking-widest text-white/80">{part(a.startsAt, { weekday: "short" })}</span>
                    <span className="font-display text-[32px] font-extrabold leading-none tabular-nums">{part(a.startsAt, { day: "numeric" })}</span>
                    <span className="text-xs font-semibold uppercase tracking-widest text-white/80">{part(a.startsAt, { month: "short" })}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-4 py-3">
                    <span className="font-display text-xl font-extrabold leading-none tabular-nums text-ink">
                      {formatTime(a.startsAt, studio.timezone, locale)}
                    </span>
                    <span className="line-clamp-2 font-semibold leading-snug text-ink">{a.serviceName}</span>
                    <span className="text-sm text-muted">
                      {t("withName", { name: a.staff.name })}
                      {a.location && ` · ${a.location.name}`}
                    </span>
                    {a.status === "PENDING_PAYMENT" && (
                      <span className="mt-1">
                        <Badge tone="caution">{t("pending")}</Badge>
                      </span>
                    )}
                  </span>
                  <span aria-hidden className="flex items-center pr-4 text-xl leading-none text-muted">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <ButtonLink href={`/b/${studio.slug}`} className="w-full">
          {t("book")}
        </ButtonLink>

        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center">
          <p className="text-sm text-ink-soft">{t("keep")}</p>
          <CopyButton value={clientLinkUrl(studio, link)} label={t("copyLink")} copiedLabel={t("copied")} />
        </div>

        {link.kind === "device" && (
          <p className="text-center text-xs text-muted">
            {t("deviceHint")}{" "}
            {contact && (
              <a href={contact} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline-offset-4 hover:underline">
                {t("writeToStudio")}
              </a>
            )}
          </p>
        )}
      </main>
      <BrandFooter />
    </div>
  );
}
