import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireVenueStaff } from "@/lib/venues/guards";
import { dayAgenda } from "@/lib/venues/agenda-data";
import { dateKeyInZone, minutesIntoDayInZone } from "@/lib/dates";
import { balanceOf } from "@/lib/venues/charges";
import { formatMoney } from "@/lib/money";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Icon } from "@/components/app/icon";
import { RentalsClient } from "./rentals-client";
import { venueNoun } from "@/lib/venues/noun";
import type { GridBlock, GridRental } from "./rental-grid";
import { rentalReminderText } from "@/lib/venues/whatsapp-text";
import { waLink } from "@/lib/appointments/whatsapp-text";

/** "YYYY-MM-DD" plus n days, as calendar arithmetic with no zone involved. */
function shiftDay(dateKey: string, n: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export default async function RentalsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await requireVenueStaff();
  const studio = user.studio;
  const t = await getTranslations("rentals");

  const { date } = await searchParams;
  const today = dateKeyInZone(new Date(), studio.timezone);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date! : today;

  const [agenda, noun] = await Promise.all([dayAgenda(studio, day), venueNoun(studio.id)]);

  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  /*
    Midnight is the end of this day, not its beginning: a booking that runs to
    00:00 would otherwise finish before it started. Anything reaching into the
    day before or after is cut to the grid.
  */
  const timeOf = (at: Date) => {
    const key = dateKeyInZone(at, studio.timezone);
    return key < day ? 0 : key > day ? 24 * 60 : minutesIntoDayInZone(at, studio.timezone);
  };
  const clock = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: studio.timezone,
  });

  /*
    Minutes are resolved here, in the studio's zone, because the browser's zone
    is not the club's — a grid laid out from the visitor's clock would put an
    eight o'clock booking in the wrong row for anyone travelling.
  */
  const rentals: GridRental[] = agenda.rentals.map((r) => ({
    id: r.id,
    balanceCents: balanceOf(r),
    charges: r.charges.map((c) => ({
      id: c.id,
      label: `${money(c.amountCents)} · ${t(`method${c.method ?? "OTHER"}`)}`,
    })),
    spaceId: r.spaceId,
    contactName: r.contactName,
    contactPhone: r.contactPhone,
    fromMin: timeOf(r.startsAt),
    toMin: timeOf(r.endsAt),
    label: `${clock.format(r.startsAt)}–${clock.format(r.endsAt)}`,
    priceCents: r.priceCents,
    status: r.status,
    source: r.source,
    notes: r.notes,
    series: Boolean(r.seriesId),
    depositLabel:
      r.depositStatus === "PAID"
        ? t("depositPaid", { amount: money(r.depositCents) })
        : r.depositStatus === "PENDING"
          ? t("depositPending", { amount: money(r.depositCents) })
          : null,
    match: r.match
      ? {
          label: `${r.match.booked + r.match.players.length}/${r.match.total}`,
          players: r.match.players.map((p) => ({
            name: p.name,
            phone: p.phone,
            link: waLink(p.phone, rentalReminderText({ spaceName: r.spaceName, startsAt: r.startsAt }, studio, p.name)),
          })),
        }
      : null,
    reminderLink: waLink(
      r.contactPhone,
      rentalReminderText({ spaceName: r.spaceName, startsAt: r.startsAt }, studio, r.contactName),
    ),
  }));

  const blocks: GridBlock[] = agenda.blocks.map((b) => ({
    id: b.id,
    spaceId: b.spaceId,
    fromMin: timeOf(b.startsAt),
    toMin: timeOf(b.endsAt),
    reason: b.reason,
  }));

  const dayLabel = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));

  const copy = {
    newRental: t("newRental"),
    duration: t("duration"),
    name: t("name"),
    phone: t("phone"),
    notes: t("notes"),
    force: t("force"),
    closed: t("closed"),
    reopen: t("reopen"),
    reopenAll: t("reopenAll"),
    bookAnyway: t("bookAnyway"),
    undoNoShow: t("undoNoShow"),
    undoTaken: t("undoTaken"),
    chargeTitle: t("chargeTitle"),
    chargeAmount: t("chargeAmount"),
    chargeMethod: t("chargeMethod"),
    charge: t("charge"),
    fullyPaid: t("fullyPaid"),
    remaining: t.raw("remaining") as string,
    undoCharge: t("undoCharge"),
    chargeBad: t("chargeBad"),
    chargeTooMuch: t("chargeTooMuch"),
    methodCASH: t("methodCASH"),
    methodBANK_TRANSFER: t("methodBANK_TRANSFER"),
    methodMERCADO_PAGO: t("methodMERCADO_PAGO"),
    methodOTHER: t("methodOTHER"),
    confirm: t("confirm"),
    taken: t("taken"),
    badDuration: t("badDuration", { noun }),
    generic: t("generic"),
    bookAt: t("bookAt"),
    blocked: t("blocked"),
    blockButton: t("blockButton"),
    blockTitle: t("blockTitle"),
    blockConfirm: t("blockConfirm"),
    allCourts: t("allCourts", { noun }),
    court: t("court", { noun }),
    from: t("from"),
    to: t("to"),
    reason: t("reason"),
    reasonHint: t("reasonHint"),
    cancel: t("cancel"),
    noShow: t("noShow"),
    wasNoShow: t("wasNoShow"),
    awaitingPayment: t("awaitingPayment"),
    acceptWithoutDeposit: t("acceptWithoutDeposit"),
    acceptWithoutDepositHint: t("acceptWithoutDepositHint"),
    sourceOnline: t("sourceOnline"),
    sourceCounter: t("sourceCounter"),
    standing: t("standing"),
    openMatch: t("openMatch"),
    openMatchEmpty: t("openMatchEmpty"),
    endSeries: t("endSeries"),
    remindWa: t("remindWa"),
    repeat: t("repeat"),
    repeatHint: t("repeatHint"),
    until: t("until"),
    seriesBooked: t.raw("seriesBooked") as string,
    seriesSkipped: t("seriesSkipped"),
  };

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("takenToday", { amount: money(agenda.takenCents) })}
      />

      {/* Day at a time: a club works a day, not a week. */}
      <div className="mb-5 flex items-center gap-2">
        <Link
          href={`/rentals?date=${shiftDay(day, -1)}`}
          aria-label={t("previous")}
          className={buttonClass("secondary", "sm")}
        >
          <Icon name="chevronLeft" className="size-4" />
        </Link>
        <span className="flex-1 text-center text-sm font-medium first-letter:uppercase text-ink">
          {dayLabel}
        </span>
        <Link
          href={`/rentals?date=${shiftDay(day, 1)}`}
          aria-label={t("next")}
          className={buttonClass("secondary", "sm")}
        >
          <Icon name="chevronRight" className="size-4" />
        </Link>
        {day !== today && (
          <Link href="/rentals" className={buttonClass("ghost", "sm")}>
            {t("today")}
          </Link>
        )}
      </div>

      {agenda.spaces.length === 0 ? (
        <Card>
          <EmptyState message={t("noSpaces", { noun })} />
          <div className="pb-5 text-center">
            <Link href="/spaces" className={buttonClass("primary", "md")}>
              {t("addSpaces", { noun })}
            </Link>
          </div>
        </Card>
      ) : (
        <RentalsClient
          date={day}
          spaces={agenda.spaces.map((s) => ({
            id: s.id,
            name: s.name,
            kind: s.kind,
            openMin: s.openMin,
            closeMin: s.closeMin,
            durationsMin: s.durationsMin,
          }))}
          rentals={rentals}
          blocks={blocks}
          fromMin={agenda.fromMin}
          toMin={agenda.toMin}
          currency={studio.currency}
          locale={locale}
          copy={copy}
        />
      )}
    </>
  );
}
