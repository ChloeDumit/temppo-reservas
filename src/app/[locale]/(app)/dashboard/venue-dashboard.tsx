import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { SessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dayAgenda, venueSummary } from "@/lib/venues/agenda-data";
import { dateKeyInZone, minutesIntoDayInZone } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { buttonClass } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState, PageHeader, SectionLabel } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { DayCard, dayCardButton } from "@/components/app/day-card";
import { DepositNotice } from "@/components/app/deposit-notice";
import { CopyButton } from "@/components/app/copy-button";
import { Icon } from "@/components/app/icon";
import { appUrlFor } from "@/lib/brand/url";
import { localePath } from "@/i18n/routing";

/**
 * A club's home: how today is selling, what is coming in the next hours, and
 * — while the club is still being set up — what is missing before the booking
 * page can show a single time.
 */
export async function VenueDashboard({ user, locale }: { user: SessionUser; locale: string }) {
  const studio = user.studio;
  const t = await getTranslations("venueHome");
  const tr = await getTranslations("rentals");
  const th = await getTranslations("home");

  const now = new Date();
  const today = dateKeyInZone(now, studio.timezone);

  const [agenda, summary, spaceCount] = await Promise.all([
    dayAgenda(studio, today),
    venueSummary(studio, now),
    db.space.count({ where: { studioId: studio.id, isActive: true } }),
  ]);

  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const bookingUrl = `${appUrlFor(studio)}${localePath(studio.locale, `/r/${studio.slug}`)}`;
  const clock = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: studio.timezone,
  });

  const nowMin = minutesIntoDayInZone(now, studio.timezone);

  /*
    How full the club is right now, counted in courts rather than bookings:
    "dos de cinco ocupadas" is the number someone behind the counter actually
    uses, and it is the one a glance at the grid would otherwise have to count.
  */
  const busyNow = new Set(
    agenda.rentals
      .filter(
        (r) =>
          r.status === "CONFIRMED" &&
          minutesIntoDayInZone(r.startsAt, studio.timezone) <= nowMin &&
          minutesIntoDayInZone(r.endsAt, studio.timezone) > nowMin,
      )
      .map((r) => r.spaceId),
  ).size;

  const todayCount = agenda.rentals.filter((r) => r.status === "CONFIRMED").length;
  // The next booking still to start or under way today.
  const nextRental = summary.upcoming.find((r) => dateKeyInZone(r.startsAt, studio.timezone) === today) ?? null;

  const todayLabel = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: studio.timezone,
  }).format(now);

  if (spaceCount === 0) {
    return (
      <>
        <PageHeader title={t("welcome", { name: user.name })} description={t("setupHint", { noun: "court" })} />
        <Card>
          <EmptyState message={t("noSpaces", { noun: "court" })} />
          <div className="pb-5 text-center">
            <Link href="/spaces" className={buttonClass("primary", "md")}>
              {t("addSpaces", { noun: "court" })}
            </Link>
          </div>
        </Card>
      </>
    );
  }

  return (
    <>
      <div className="mb-4">
        <p className="text-sm text-muted">{todayLabel.replace(/^./, (c) => c.toUpperCase())}</p>
        <h1 className="text-[28px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-4xl">
          {t("welcome", { name: user.name.split(" ")[0] })}
        </h1>
      </div>

      <DepositNotice user={user} />

      <DayCard
        eyebrow={th("dayEyebrow")}
        headline={th("rentalHeadline", { count: todayCount })}
        sub={nextRental ? undefined : todayCount ? th("dayDoneSub") : th("dayEmptySub")}
        next={
          nextRental
            ? {
                time: clock.format(nextRental.startsAt),
                title: nextRental.contactName,
                detail: `${nextRental.space.name} · ${money(nextRental.priceCents)}`,
                badge: nextRental.startsAt <= now ? th("now") : th("next"),
              }
            : null
        }
        action={
          <Link href="/rentals" className={dayCardButton}>
            {t("openAgenda")} →
          </Link>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("busyNow")} value={`${busyNow}/${spaceCount}`} />
        <Stat label={t("bookedToday")} value={money(agenda.takenCents)} tone="positive" />
        <div className="col-span-2 sm:col-span-1">
          <Stat label={t("next24")} value={String(summary.todayCount)} />
        </div>
      </div>

      {/*
        The link players book from. Without it on Inicio a club had no way to
        find its own booking page short of typing the address.
      */}
      <Card className="mb-6">
        <CardBody className="space-y-3">
          <div>
            <p className="text-[15px] font-semibold text-ink">{t("shareTitle")}</p>
            <p className="mt-0.5 text-xs text-muted">{t("shareHint")}</p>
          </div>
          <p className="break-all rounded-[var(--radius-md)] bg-sunken px-3 py-2 text-sm text-ink-soft">{bookingUrl}</p>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={bookingUrl} label={t("copyLink")} copiedLabel={t("copied")} className="min-h-10 px-4" />
            <Link
              href={`/r/${studio.slug}`}
              target="_blank"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-1 text-sm font-medium text-ink transition-colors hover:border-accent"
            >
              <Icon name="eye" className="size-4" />
              {t("viewPage")}
            </Link>
          </div>
        </CardBody>
      </Card>

      <SectionLabel>{t("coming")}</SectionLabel>
      {summary.upcoming.length === 0 ? (
        <Card>
          <EmptyState message={t("nothingComing")} />
        </Card>
      ) : (
        <div className="space-y-2">
          {summary.upcoming.map((rental) => (
            <Card key={rental.id}>
              <CardBody className="flex items-center gap-3 py-3">
                <span className="font-display text-lg tabular-nums text-ink">
                  {clock.format(rental.startsAt)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-ink">{rental.contactName}</span>
                  <span className="block truncate text-xs text-muted">
                    {rental.space.name}
                    {rental.source === "ONLINE" ? ` · ${tr("sourceOnline")}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-ink-soft">
                  {money(rental.priceCents)}
                </span>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
