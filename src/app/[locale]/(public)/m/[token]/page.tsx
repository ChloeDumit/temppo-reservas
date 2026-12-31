import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/lib/db";
import { accentVars } from "@/lib/color";
import { dateKeyInZone, formatTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { depositMethods } from "@/lib/appointments/methods";
import { onlineSurchargeFor } from "@/lib/appointments/deposit";
import { findByManageToken } from "@/lib/appointments/book";
import { findRentalByManageToken } from "@/lib/venues/book";
import { RentalManage } from "./rental-manage";
import { CourseManage } from "./course-manage";
import { MatchManage } from "./match-manage";
import { findPlayerByToken } from "@/lib/venues/matches";
import { findEnrollmentByToken } from "@/lib/courses";
import { whenText, waLink } from "@/lib/appointments/whatsapp-text";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { BrandFooter } from "@/components/brand-footer";
import { CopyButton } from "@/components/app/copy-button";
import { manageUrlFor } from "@/lib/appointments/notify";
import { clientLinkToken, clientLinkUrl, deviceLinkOf, linkCovers, readClientLink } from "@/lib/appointments/client-link";
import { Link } from "@/i18n/navigation";
import { CancelForm, PayForm, RescheduleForm } from "./manage-forms";
import { CelebrationBadge } from "@/components/app/celebration";
import { Icon } from "@/components/app/icon";
import { googleCalendarUrl } from "@/lib/calendar-links";
import { syncLoyalty } from "@/lib/loyalty";
import { ClientLoyalty } from "@/components/app/client-loyalty";

// The token is a secret; keep it out of search engines and referrers.
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; token: string }>;
  searchParams: Promise<{ paid?: string; new?: string; de?: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const query = await searchParams;

  const appt = await findByManageToken(token);

  /*
    One link shape across the verticals: a client is handed /m/<token> whether
    they booked a chair or a court, and this decides which it was. Appointments
    are looked up first only because they came first — the tokens are random
    and cannot collide.
  */
  if (!appt) {
    const rental = await findRentalByManageToken(token);
    if (rental) {
      return <RentalManage rental={rental} token={token} locale={locale} paid={query.paid === "1"} />;
    }
    const player = await findPlayerByToken(token);
    if (player) return <MatchManage player={player} token={token} locale={locale} />;
    const enrollment = await findEnrollmentByToken(token);
    if (enrollment) {
      return <CourseManage enrollment={enrollment} token={token} locale={locale} paid={query.paid === "1"} isNew={Boolean(query.new)} />;
    }
    notFound();
  }
  const { studio } = appt;
  const t = await getTranslations("manage");
  const now = new Date();

  const transfer = await db.payment.findFirst({
    where: { appointmentId: appt.id, method: "BANK_TRANSFER", status: "PENDING" },
  });

  // A hold that ran out is over, even before the sweep marks it so.
  const holdOver = appt.status === "PENDING_PAYMENT" && appt.holdExpiresAt !== null && appt.holdExpiresAt <= now;
  const status = holdOver ? "EXPIRED" : appt.status;
  const live = status === "CONFIRMED" || status === "PENDING_PAYMENT";
  const upcoming = live && appt.startsAt > now;
  const cutoff = new Date(appt.startsAt.getTime() - studio.cancellationCutoffHours * 3_600_000);
  const late = now > cutoff;
  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const methods = depositMethods(studio);
  const mpSurcharge = methods.mp ? onlineSurchargeFor(appt.depositCents, studio) : 0;
  const total = appt.priceCents;

  const statusBadge = {
    PENDING_PAYMENT: <Badge tone="caution">{t("statusPending")}</Badge>,
    CONFIRMED: <Badge tone="positive">{t("statusConfirmed")}</Badge>,
    CANCELLED: <Badge>{t("statusCancelled")}</Badge>,
    LATE_CANCELLED: <Badge>{t("statusCancelled")}</Badge>,
    COMPLETED: <Badge>{t("statusDone")}</Badge>,
    NO_SHOW: <Badge>{t("statusNoShow")}</Badge>,
    EXPIRED: <Badge tone="critical">{t("statusExpired")}</Badge>,
  }[status];

  const receiptLink =
    transfer &&
    waLink(
      studio.whatsappNumber,
      t("receiptMessage", {
        code: transfer.shortCode ?? "",
        name: appt.client.user.name,
        amount: money(transfer.amountCents),
        service: appt.serviceName,
        when: whenText(appt.startsAt, studio),
      }),
    );
  const contact = waLink(studio.whatsappNumber, t("hello", { studio: studio.name }));
  const manageUrl = manageUrlFor(studio, token);
  // Back to the list she came from, or to what this browser booked here.
  const from = readClientLink(typeof query.de === "string" ? query.de : null);
  const listLink = from && linkCovers(from, appt) ? from : deviceLinkOf(appt);
  const selfText = t("selfMessage", { service: appt.serviceName, url: manageUrl });
  const selfLink = waLink(
    appt.client.user.phone,
    listLink ? `${selfText}\n\n${t("selfMessageAll", { url: clientLinkUrl(studio, listLink) })}` : selfText,
  );
  const loyalty = await syncLoyalty(studio.id, appt.clientId).catch(() => null);
  const celebrate = Boolean(query.new || query.paid === "1") && live;
  const firstName = appt.client.user.name.split(" ")[0];
  const datePart = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...opts, timeZone: studio.timezone }).format(appt.startsAt).replace(".", "");
  const dateParts = { weekday: datePart({ weekday: "short" }), day: datePart({ day: "numeric" }), month: datePart({ month: "short" }) };
  const googleUrl = googleCalendarUrl({
    title: `${appt.serviceName} · ${studio.name}`,
    startsAt: appt.startsAt,
    endsAt: appt.endsAt,
    location: appt.location?.address ?? appt.location?.name ?? null,
    details: manageUrl,
  });
  const card = "rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-soft)]";

  return (
    <div className="accent-scope flex min-h-dvh flex-col" style={accentVars(studio.accentColor)}>
      <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 pb-16 pt-8">
        {celebrate ? (
          <header className="text-center">
            <CelebrationBadge />
            <p className="mt-2 text-sm font-semibold uppercase tracking-widest text-accent">{studio.name}</p>
            <h1 className="mt-1 text-[32px] font-extrabold leading-[1.05] tracking-tight text-ink">
              {status === "CONFIRMED" ? t("celebrateTitle", { name: firstName }) : t("almostTitle", { name: firstName })}
            </h1>
            <p className="mt-2 text-[15px] text-ink-soft">
              {status === "CONFIRMED" ? t("celebrateSub") : t("almostSub")}
            </p>
          </header>
        ) : (
          <header className="text-center">
            <p className="text-sm font-medium uppercase tracking-widest text-accent">{studio.name}</p>
            <h1 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight">{t("title")}</h1>
          </header>
        )}

        {celebrate && (
          <>
            {/* The date, big, the way it goes on the fridge. */}
            <section className="flex overflow-hidden rounded-[var(--radius-lg)] bg-accent text-white shadow-[var(--shadow-lift)]">
              <div className="flex w-24 shrink-0 flex-col items-center justify-center bg-black/15 py-4">
                <span className="text-xs font-semibold uppercase tracking-widest text-white/80">{dateParts.weekday}</span>
                <span className="font-display text-[44px] font-extrabold leading-none tabular-nums">{dateParts.day}</span>
                <span className="text-xs font-semibold uppercase tracking-widest text-white/80">{dateParts.month}</span>
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-4">
                <span className="font-display text-[32px] font-extrabold leading-none tabular-nums">
                  {formatTime(appt.startsAt, studio.timezone, locale)}
                </span>
                <span className="mt-1.5 line-clamp-2 font-semibold leading-snug">{appt.serviceName}</span>
                <span className="truncate text-sm text-white/80">{t("withName", { name: appt.staff.name })}</span>
              </div>
            </section>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={`/api/calendar/${token}`}
                className="pressable flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-sm font-semibold text-ink shadow-[var(--shadow-soft)]"
              >
                <Icon name="calendar" className="size-4 text-accent" />
                {t("addToCalendar")}
              </a>
              {(selfLink ?? contact) && (
                <a
                  href={(selfLink ?? contact)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pressable flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#25D366] px-3 text-sm font-semibold text-[#0b3d22] shadow-[var(--shadow-soft)]"
                >
                  <Icon name="whatsapp" className="size-4" />
                  {selfLink ? t("saveOnWhatsapp") : t("writeOnWhatsapp")}
                </a>
              )}
            </div>
            <p className="-mt-2 text-center text-xs text-muted">
              <a href={googleUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
                {t("googleCalendar")}
              </a>
            </p>
          </>
        )}

        {query.paid === "1" && status === "PENDING_PAYMENT" && (
          <p className="rounded-[var(--radius-md)] bg-positive-soft px-4 py-3 text-sm text-positive">{t("paymentProcessing")}</p>
        )}
        {query.paid === "0" && status === "PENDING_PAYMENT" && (
          <p className="rounded-[var(--radius-md)] bg-critical-soft px-4 py-3 text-sm text-critical">{t("paymentFailed")}</p>
        )}

        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-ink">{appt.serviceName}</p>
              {appt.addOns.length > 0 && <p className="text-sm text-muted">+ {appt.addOns.map((a) => a.name).join(", ")}</p>}
            </div>
            {statusBadge}
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{t("when")}</dt>
              <dd className="text-right font-medium text-ink">{whenText(appt.startsAt, studio)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{t("with")}</dt>
              <dd className="font-medium text-ink">{appt.staff.name}</dd>
            </div>
            {appt.location && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{t("where")}</dt>
                <dd className="text-right font-medium text-ink">
                  {appt.location.name}
                  {appt.location.address && <span className="block text-xs font-normal text-muted">{appt.location.address}</span>}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-muted">{t("price")}</dt>
              <dd className="tabular-nums text-ink">{money(total)}</dd>
            </div>
            {appt.depositCents > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{t("deposit")}</dt>
                <dd className="tabular-nums text-ink">
                  {money(appt.depositCents)}{" "}
                  <span className="text-muted">
                    · {t(`deposit${appt.depositStatus}` as "depositPAID")}
                  </span>
                </dd>
              </div>
            )}
          </dl>
        </section>

        {listLink && (
          <Link
            href={`/mis/${clientLinkToken(listLink)}`}
            prefetch={false}
            className={`${card} pressable flex items-center gap-3`}
          >
            <Icon name="calendar" className="size-5 shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink">{t("allUpcoming")}</span>
              <span className="block text-sm text-muted">{t("allUpcomingHint")}</span>
            </span>
            <span aria-hidden className="text-xl leading-none text-muted">
              ›
            </span>
          </Link>
        )}

        {loyalty && <ClientLoyalty card={loyalty} studio={studio} />}

        {query.new && !appt.client.user.email && live && (
          // Without an email this page is her only way back to the booking.
          <section className={`${card} space-y-3`}>
            <p className="text-sm text-ink">{t("saveLink")}</p>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={manageUrl} label={t("copyLink")} copiedLabel={t("copied")} />
              {selfLink && !celebrate && (
                <ButtonLink href={selfLink} size="sm" variant="secondary">
                  {t("sendToMyWhatsapp")}
                </ButtonLink>
              )}
            </div>
          </section>
        )}

        {status === "PENDING_PAYMENT" && (
          <section className={card}>
            {transfer ? (
              <div className="space-y-3">
                <p className="text-sm text-ink">{t("transferSteps", { amount: money(transfer.amountCents) })}</p>
                {studio.transferInstructions && (
                  <p className="whitespace-pre-line rounded-[var(--radius-md)] border border-line px-3 py-2.5 text-sm text-ink">
                    {studio.transferInstructions}
                  </p>
                )}
                <p className="rounded-[var(--radius-md)] bg-sunken py-3 text-center font-mono text-xl tracking-widest text-ink">
                  {transfer.shortCode}
                </p>
                {receiptLink && (
                  <ButtonLink href={receiptLink} className="h-auto! min-h-12 w-full whitespace-normal! py-2 text-center leading-snug">
                    {t("sendReceipt")}
                  </ButtonLink>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-ink">{t("payToConfirm", { amount: money(appt.depositCents) })}</p>
                <PayForm
                  token={token}
                  hasEmail={Boolean(appt.client.user.email)}
                  methods={methods}
                />
                {mpSurcharge > 0 && (
                  <p className="text-xs text-muted">
                    {t("mpSurcharge", { fee: money(mpSurcharge), total: money(appt.depositCents + mpSurcharge) })}
                  </p>
                )}
              </div>
            )}
            {appt.holdExpiresAt && (
              <p className="mt-3 text-xs text-muted">
                {t("holdUntil", {
                  time:
                    dateKeyInZone(appt.holdExpiresAt, studio.timezone) === dateKeyInZone(now, studio.timezone)
                      ? formatTime(appt.holdExpiresAt, studio.timezone, locale)
                      : whenText(appt.holdExpiresAt, studio),
                })}
              </p>
            )}
          </section>
        )}

        {upcoming && (
          <section className="space-y-2">
            {!late && appt.serviceId && (
              <RescheduleForm
                token={token}
                slug={studio.slug}
                serviceId={appt.serviceId}
                staffId={appt.staffId}
                locationId={appt.locationId}
                addOnIds={appt.addOns.map((a) => a.addOnId).filter((id): id is string => Boolean(id))}
                timeZone={studio.timezone}
                today={dateKeyInZone(now, studio.timezone)}
              />
            )}
            <CancelForm token={token} late={late && appt.depositStatus === "PAID"} />
            <p className="px-1 text-center text-xs text-muted">
              {late
                ? t("pastCutoff")
                : t("cutoffNote", { hours: studio.cancellationCutoffHours })}
            </p>
          </section>
        )}

        {!upcoming && (
          <ButtonLink href={`/b/${studio.slug}`} variant="secondary" className="w-full">
            {t("bookAgain")}
          </ButtonLink>
        )}

        {contact && (
          <p className="text-center text-sm">
            <a href={contact} className="font-medium text-accent underline-offset-4 hover:underline">
              {t("writeToStudio")}
            </a>
          </p>
        )}
      </main>
      <BrandFooter />
    </div>
  );
}
