import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { startOfMonthInZone } from "@/lib/dates";
import { appointmentSummary, attendanceSummary, financialSummary, instructorPayroll } from "@/lib/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Stat } from "@/components/ui/stat";
import { BarChart } from "@/components/ui/bar-chart";
import { Input } from "@/components/ui/field";
import { Button, buttonClass } from "@/components/ui/button";
import { PageHeader, EmptyState } from "@/components/ui/page-header";
import { occupancySummary } from "@/lib/venues/occupancy";
import { dateKeyInZone } from "@/lib/dates";
import { venueNoun } from "@/lib/venues/noun";

const EXPORTS = [
  ["payments", "exportPayments"],
  ["transactions", "exportTransactions"],
  ["bookings", "exportBookings"],
  ["payroll", "exportPayroll"],
  ["students", "exportStudents"],
  ["audit", "exportAudit"],
] as const;

/** A club exports its money and its bookings; it has no classes or payroll. */
const VENUE_EXPORTS = [
  ["payments", "exportPayments"],
  ["transactions", "exportTransactions"],
  ["rentals", "exportRentals"],
  ["audit", "exportAudit"],
] as const;

/** An appointment business exports its appointments and clients instead of class rows. */
const BEAUTY_EXPORTS = [
  ["payments", "exportPayments"],
  ["transactions", "exportTransactions"],
  ["appointments", "exportAppointments"],
  ["clients", "exportClients"],
  ["audit", "exportAudit"],
] as const;

export default async function ReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;

  const user = await requireAdmin();
  const studio = user.studio;
  // Teacher payroll is paid per class taught; an appointment business has none.
  const beauty = studio.vertical === "APPOINTMENTS";
  const venues = studio.vertical === "VENUES";
  // Neither has classes, so neither has attendance or a teacher to pay.
  const noClasses = beauty || venues;
  const t = await getTranslations("reports");
  const tp = await getTranslations("payments");

  const now = new Date();
  const defaultFrom = startOfMonthInZone(now, studio.timezone);

  const isDate = (value?: string) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const from = isDate(query.from) ? new Date(`${query.from}T00:00:00Z`) : defaultFrom;
  const to = isDate(query.to)
    ? new Date(new Date(`${query.to}T00:00:00Z`).getTime() + 86_400_000)
    : now;

  const range = { from, to };

  /*
    The activity log used to be rendered here, sixty rows of "payment.approve"
    and "student.update" under the accounts. It is a security trail, not a
    report: nobody reading their month's balance is also auditing who edited a
    student, and it buried the exports under a wall of noise. It is still
    downloadable below, which is where an audit trail is actually useful.
  */
  const [finance, attendance, payroll, visits, incomeRows] = await Promise.all([
    financialSummary(studio.id, range),
    noClasses ? Promise.resolve({ booked: 0, attended: 0, noShow: 0, cancelled: 0 }) : attendanceSummary(studio.id, range),
    noClasses ? Promise.resolve([]) : instructorPayroll(studio.id, range),
    beauty ? appointmentSummary(studio.id, range) : Promise.resolve(null),
    db.transaction.findMany({
      where: { studioId: studio.id, type: "INCOME", occurredAt: { gte: from, lt: to } },
      select: { amountCents: true, occurredAt: true },
      orderBy: { occurredAt: "asc" },
    }),
  ]);

  // Bucket income into calendar weeks for the chart.
  const weekBuckets = new Map<string, number>();
  for (const row of incomeRows) {
    const monday = new Date(row.occurredAt);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const key = monday.toISOString().slice(0, 10);
    weekBuckets.set(key, (weekBuckets.get(key) ?? 0) + row.amountCents);
  }
  const chartBars = [...weekBuckets.entries()].map(([key, cents]) => ({
    label: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${key}T12:00:00Z`)),
    value: cents,
  }));

  const occupancy = venues
    ? await occupancySummary(
        studio,
        isDate(query.from) ? query.from! : dateKeyInZone(defaultFrom, studio.timezone),
        isDate(query.to) ? query.to! : dateKeyInZone(now, studio.timezone),
      )
    : null;
  const noun = venues ? await venueNoun(studio.id) : "court";

  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const hours = (min: number) => (min / 60).toLocaleString(locale, { maximumFractionDigits: 1 });
  const pct = (value: number | null) => (value === null ? "—" : `${value}%`);
  const payrollTotal = payroll.reduce((sum, row) => sum + row.payCents, 0);

  const fromValue = query.from ?? from.toISOString().slice(0, 10);
  const toValue = query.to ?? now.toISOString().slice(0, 10);
  const exportQuery = `?from=${fromValue}&to=${toValue}`;

  return (
    <>
      <PageHeader title={t("title")} description={t(venues ? "subtitleVenues" : beauty ? "subtitleBeauty" : "subtitle")} />

      <Card className="mb-5">
        <CardBody>
          <form className="grid grid-cols-1 items-end gap-3 min-[360px]:grid-cols-2 sm:flex sm:flex-wrap">
            <div className="min-w-0 sm:w-44">
              <label htmlFor="from" className="mb-1.5 block text-sm font-medium text-ink-soft">
                {t("from")}
              </label>
              <Input id="from" name="from" type="date" defaultValue={fromValue} />
            </div>
            <div className="min-w-0 sm:w-44">
              <label htmlFor="to" className="mb-1.5 block text-sm font-medium text-ink-soft">
                {t("to")}
              </label>
              <Input id="to" name="to" type="date" defaultValue={toValue} />
            </div>
            <Button type="submit" variant="secondary" className="min-[360px]:col-span-2 sm:col-span-1">
              {t("apply")}
            </Button>
          </form>
        </CardBody>
      </Card>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={tp("balance")} value={money(finance.net)} tone={finance.net >= 0 ? "positive" : "critical"} />
        {occupancy ? (
          <>
            <Stat label={t("occupancy")} value={pct(occupancy.percent)} />
            <Stat label={t("rentalsHeld")} value={occupancy.bookings} />
            <Stat label={t("noShow")} value={occupancy.noShow} tone={occupancy.noShow > 0 ? "accent" : undefined} />
          </>
        ) : visits ? (
          <>
            <Stat label={t("billed")} value={money(visits.billedCents)} />
            <Stat label={t("completedAppointments")} value={visits.completed} />
            <Stat label={t("noShowAppointments")} value={visits.noShow} tone={visits.noShow > 0 ? "accent" : undefined} />
          </>
        ) : (
          <>
            <Stat label={t("attended")} value={attendance.attended} />
            <Stat label={t("noShow")} value={attendance.noShow} tone={attendance.noShow > 0 ? "accent" : undefined} />
            <Stat label={t("payrollTotal")} value={money(payrollTotal)} />
          </>
        )}
      </div>

      <Card className="mb-5">
        <CardHeader title={t("weekly")} />
        <CardBody>
          <BarChart
            bars={chartBars}
            formatValue={(cents) => money(cents)}
            emptyLabel={t("noChartData")}
          />
        </CardBody>
      </Card>

      {occupancy && (
        <Card className="mb-5">
          <CardHeader title={t("occupancyBySpace", { noun })} description={t("occupancyHint")} />
          {occupancy.spaces.length === 0 ? (
            <EmptyState message={t("occupancyEmpty", { noun })} mascot={false} />
          ) : (
            <>
              <ul className="divide-y divide-line lg:hidden">
                {occupancy.spaces.map((row) => (
                  <li key={row.id} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <p className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{row.name}</p>
                      <p className="shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums text-ink">
                        {money(row.incomeCents)}
                      </p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${row.percent ?? 0}%` }} />
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {pct(row.percent)} · {t("bookingsCount", { count: row.bookings })} · {hours(row.bookedMin)} h
                    </p>
                  </li>
                ))}
              </ul>

              <div className="hidden lg:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                      <th className="px-5 py-2 font-medium">{t("space", { noun })}</th>
                      <th className="px-4 py-2 font-medium">{t("occupancy")}</th>
                      <th className="px-4 py-2 font-medium">{t("rentalsHeld")}</th>
                      <th className="px-4 py-2 font-medium">{t("hoursBooked")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("income")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {occupancy.spaces.map((row) => (
                      <tr key={row.id}>
                        <td className="px-5 py-2.5 font-medium">{row.name}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-sunken">
                              <div className="h-full rounded-full bg-accent" style={{ width: `${row.percent ?? 0}%` }} />
                            </div>
                            <span className="tabular-nums">{pct(row.percent)}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">{row.bookings}</td>
                        <td className="px-4 py-2.5 tabular-nums">{hours(row.bookedMin)}</td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{money(row.incomeCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line-strong">
                      <td className="px-5 py-2.5 font-medium" colSpan={4}>
                        {t("total")}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right font-display text-base font-semibold tabular-nums">
                        {money(occupancy.incomeCents)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </Card>
      )}

      {occupancy && (
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title={t("howTheyBook")} />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {[
                  [t("bookedOnline"), occupancy.online],
                  [t("bookedCounter"), occupancy.counter],
                  [t("bookedStanding"), occupancy.standing],
                  [t("cancelledRentals"), occupancy.cancelled],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex items-center justify-between gap-3">
                    <dt className="text-ink-soft">{label}</dt>
                    <dd className="font-medium tabular-nums text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("busiestHours")} description={t("busiestHoursHint")} />
            <CardBody>
              <BarChart
                bars={occupancy.busiestHours.map((h) => ({
                  label: `${String(h.hour).padStart(2, "0")}:00`,
                  value: h.count,
                }))}
                formatValue={(n) => String(n)}
                emptyLabel={t("noChartData")}
              />
            </CardBody>
          </Card>
        </div>
      )}

      {!noClasses && (
        <Card className="mb-5">
          <CardHeader title={t("payroll")} />
          {payroll.length === 0 ? (
            <EmptyState message={t("payrollEmpty")} mascot={false} />
          ) : (
            <>
              <ul className="divide-y divide-line lg:hidden">
                {payroll.map((row) => (
                  <li key={row.instructorId} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-ink">{row.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {row.classes} {t("classes").toLowerCase()} · {(row.minutes / 60).toFixed(1)}h
                        · {t(`basis${row.basis}`)}
                      </p>
                    </div>
                    <p className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">
                      {money(row.payCents)}
                    </p>
                  </li>
                ))}
                <li className="flex items-center justify-between px-4 py-3">
                  <span className="text-sm font-medium">{t("payrollTotal")}</span>
                  <span className="font-display text-lg font-semibold tabular-nums">
                    {money(payrollTotal)}
                  </span>
                </li>
              </ul>

              <div className="hidden lg:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                      <th className="px-5 py-2 font-medium">{t("instructor")}</th>
                      <th className="px-4 py-2 font-medium">{t("classes")}</th>
                      <th className="px-4 py-2 font-medium">{t("hours")}</th>
                      <th className="px-4 py-2 font-medium">{t("attendees")}</th>
                      <th className="px-4 py-2 font-medium">{t("basis")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("pay")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {payroll.map((row) => (
                      <tr key={row.instructorId}>
                        <td className="px-5 py-2.5 font-medium">{row.name}</td>
                        <td className="px-4 py-2.5 tabular-nums">{row.classes}</td>
                        <td className="px-4 py-2.5 tabular-nums">{(row.minutes / 60).toFixed(1)}</td>
                        <td className="px-4 py-2.5 tabular-nums">{row.attendees}</td>
                        <td className="px-4 py-2.5 text-muted">{t(`basis${row.basis}`)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{money(row.payCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line-strong">
                      <td className="px-5 py-2.5 font-medium" colSpan={5}>
                        {t("payrollTotal")}
                      </td>
                      <td className="px-4 py-2.5 text-right font-display text-base font-semibold tabular-nums">
                        {money(payrollTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </Card>
      )}

      <Card>
        <CardHeader title={t("exports")} description={t("exportsHint")} />
        <CardBody className="flex flex-wrap gap-2">
          {(venues ? VENUE_EXPORTS : beauty ? BEAUTY_EXPORTS : EXPORTS).map(([kind, label]) => (
            <a
              key={kind}
              href={`/api/export/${kind}${exportQuery}`}
              className={buttonClass("secondary", "sm")}
            >
              {t(label)}
            </a>
          ))}
        </CardBody>
      </Card>

    </>
  );
}
