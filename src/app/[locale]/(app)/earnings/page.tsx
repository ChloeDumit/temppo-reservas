import { getTranslations, setRequestLocale } from "next-intl/server";
import { ADMIN_ROLES } from "@/lib/auth/guards";
import { requireAppointmentStaff } from "@/lib/appointments/guards";
import { appointmentBusinessCents, staffAppointmentsDone, staffEarnings, type StaffEarnings } from "@/lib/appointments/earnings";
import { formatMoney } from "@/lib/money";
import { startOfMonthInZone } from "@/lib/dates";
import { initials } from "@/lib/initials";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Stat } from "@/components/ui/stat";
import { Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { PageHeader, EmptyState } from "@/components/ui/page-header";

function Avatar({ row }: { row: Pick<StaffEarnings, "name" | "photoUrl"> }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-sm font-semibold text-accent-ink">
      {row.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={row.photoUrl} alt="" className="size-full object-cover" />
      ) : (
        initials(row.name)
      )}
    </span>
  );
}

/**
 * What each professional brought in and how it splits with the business. The
 * owner sees everyone and sets each one's share; a professional sees only hers.
 */
export default async function EarningsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;

  const user = await requireAppointmentStaff();
  const studio = user.studio;
  const isAdmin = ADMIN_ROLES.includes(user.role);
  const t = await getTranslations("earnings");

  const now = new Date();
  const isDate = (value?: string) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
  const from = isDate(query.from) ? new Date(`${query.from}T00:00:00Z`) : startOfMonthInZone(now, studio.timezone);
  const to = isDate(query.to) ? new Date(new Date(`${query.to}T00:00:00Z`).getTime() + 86_400_000) : now;
  const range = { from, to };

  const [rows, mine] = await Promise.all([
    staffEarnings(studio.id, range, isAdmin ? undefined : user.id),
    isAdmin ? Promise.resolve([]) : staffAppointmentsDone(studio.id, user.id, range),
  ]);
  const money = (cents: number) => formatMoney(cents, studio.currency, locale);
  const total = rows.reduce(
    (acc, r) => ({ billed: acc.billed + r.billedCents, business: acc.business + r.businessCents, staff: acc.staff + r.staffCents }),
    { billed: 0, business: 0, staff: 0 },
  );
  const me = rows[0];
  const dayFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: studio.timezone });

  const fromValue = query.from ?? from.toISOString().slice(0, 10);
  const toValue = query.to ?? now.toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title={t(isAdmin ? "title" : "titleMine")} description={t(isAdmin ? "subtitle" : "subtitleMine")} />

      <Card className="mb-5">
        <CardBody>
          {/* Side by side even on a phone; the button underneath, full width. */}
          <form className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap">
            <div className="min-w-0">
              <label htmlFor="from" className="mb-1.5 block text-sm font-medium text-ink-soft">{t("from")}</label>
              <Input id="from" name="from" type="date" defaultValue={fromValue} className="min-w-0 px-2 text-[13px] sm:w-44 sm:px-3 sm:text-sm" />
            </div>
            <div className="min-w-0">
              <label htmlFor="to" className="mb-1.5 block text-sm font-medium text-ink-soft">{t("to")}</label>
              <Input id="to" name="to" type="date" defaultValue={toValue} className="min-w-0 px-2 text-[13px] sm:w-44 sm:px-3 sm:text-sm" />
            </div>
            <Button type="submit" variant="secondary" className="col-span-2 w-full sm:w-auto">{t("apply")}</Button>
          </form>
        </CardBody>
      </Card>

      {isAdmin ? (
        <>
          {/* Two across on a phone, the third underneath: three cut the amounts short. */}
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label={t("billed")} value={money(total.billed)} />
            <Stat label={t("business")} value={money(total.business)} tone="positive" />
            <div className="col-span-2 sm:col-span-1">
              <Stat label={t("professionals")} value={money(total.staff)} />
            </div>
          </div>

          <Card>
            <CardHeader title={t("byProfessional")} description={t("byProfessionalHint")} />
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.staffId} className="space-y-3 px-4 py-4">
                  <div className="flex items-center gap-3">
                    <Avatar row={r} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{r.name}</p>
                      <p className="text-xs text-muted">{t("appointments", { count: r.appointments })} · {money(r.billedCents)}</p>
                    </div>
                    {r.isOwner && <span className="shrink-0 whitespace-nowrap rounded-full bg-sunken px-2.5 py-1 text-xs font-medium text-ink-soft">{t("ownerAll")}</span>}
                  </div>
                  {!r.isOwner && (
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <p className="rounded-[var(--radius-md)] bg-sunken px-3 py-2">
                        <span className="block text-xs text-muted">{t("forBusiness")}</span>
                        <span className="font-semibold tabular-nums text-ink">{money(r.businessCents)}</span>
                      </p>
                      <p className="rounded-[var(--radius-md)] bg-accent-soft px-3 py-2">
                        <span className="block text-xs text-accent-ink/80">{t("forHer", { name: r.name.split(" ")[0] })}</span>
                        <span className="font-semibold tabular-nums text-accent-ink">{money(r.staffCents)}</span>
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </>
      ) : me ? (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label={t("yours")} value={money(me.staffCents)} tone="positive" />
            <Stat label={t("billed")} value={money(me.billedCents)} />
            <div className="col-span-2 sm:col-span-1">
              <Stat label={t("appointmentsDone")} value={me.appointments} />
            </div>
          </div>
          {me.businessCents > 0 && (
            <p className="mb-4 px-1 text-sm text-muted">{t("splitMine", { business: money(me.businessCents) })}</p>
          )}
          <Card>
            <CardHeader title={t("detail")} />
            {mine.length === 0 ? (
              <EmptyState message={t("empty")} />
            ) : (
              <ul className="divide-y divide-line">
                {mine.map((a) => {
                  const hers = me.isOwner ? a.priceCents : a.priceCents - appointmentBusinessCents(a.priceCents, a.service?.businessCutCents);
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{a.serviceName}</span>
                        <span className="block text-xs text-muted">{dayFmt.format(a.startsAt)} · {a.client.user.name}</span>
                      </span>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="block font-medium text-ink">{money(hers)}</span>
                        {hers !== a.priceCents && <span className="block text-xs text-muted">{t("of", { amount: money(a.priceCents) })}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      ) : null}
    </>
  );
}
