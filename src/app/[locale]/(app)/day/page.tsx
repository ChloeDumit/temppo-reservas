import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Vertical } from "@/generated/prisma/enums";
import { redirect } from "@/i18n/navigation";
import { Link } from "@/i18n/navigation";
import { ADMIN_ROLES, requireStaff } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { ensureInstances } from "@/lib/classes";
import { dateKeyInZone, formatTime, wallTimeToUtc } from "@/lib/dates";
import { shiftDateKey } from "@/lib/appointments/slots";
import { dayItems, type DayItem } from "@/lib/day-items";
import { studioVerticals } from "@/lib/verticals";
import { isMixedNow } from "@/lib/verticals-server";
import { PageHeader } from "@/components/ui/page-header";
import { Icon } from "@/components/app/icon";
import { cn } from "@/lib/cn";

/*
  The day of a business with more than one product, in one place: a column per
  person (her appointments and the classes she teaches) and one per court.
  Each block opens where it is handled — the agenda, the class, the rentals —
  so this view only reads. A professional or teacher sees her own column.
*/

type Column = { key: string; name: string; items: DayItem[] };

const KIND_TINT: Record<Vertical, string> = {
  APPOINTMENTS: "border-l-accent",
  CLASSES: "border-l-[#3F6C8F]",
  VENUES: "border-l-[#5B8C3A]",
};

export default async function DayPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ date?: string; ver?: string; col?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;

  const user = await requireStaff();
  const studio = user.studio;
  if (!(await isMixedNow(studio))) redirect({ href: "/dashboard", locale });

  const t = await getTranslations("day");
  const tv = await getTranslations("verticals");
  const tz = studio.timezone;
  const today = dateKeyInZone(new Date(), tz);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "") ? query.date! : today;
  const offered = studioVerticals(studio);
  const ver = offered.find((v) => v === query.ver) ?? null;
  const kinds = ver ? [ver] : offered;
  const isAdmin = ADMIN_ROLES.includes(user.role);

  if (kinds.includes("CLASSES")) await ensureInstances(studio);
  const from = wallTimeToUtc(date, "00:00", tz);
  const to = wallTimeToUtc(shiftDateKey(date, 1), "00:00", tz);
  const items = await dayItems(studio.id, kinds, from, to, { personId: isAdmin ? undefined : user.id, locale });

  // People who have something today, then courts; everyone working shows even when free.
  const people = new Map<string, Column>();
  const courts = new Map<string, Column>();
  for (const item of items) {
    if (item.kind === "VENUES") {
      const col = courts.get(item.spaceId!) ?? { key: `s-${item.spaceId}`, name: item.title, items: [] };
      col.items.push(item);
      courts.set(item.spaceId!, col);
    } else {
      const id = item.personId ?? "none";
      const col = people.get(id) ?? { key: `p-${id}`, name: item.personName ?? t("unassigned"), items: [] };
      col.items.push(item);
      people.set(id, col);
    }
  }
  if (kinds.includes("VENUES") && isAdmin) {
    const spaces = await db.space.findMany({ where: { studioId: studio.id, isActive: true }, select: { id: true, name: true }, orderBy: { position: "asc" } });
    for (const s of spaces) if (!courts.has(s.id)) courts.set(s.id, { key: `s-${s.id}`, name: s.name, items: [] });
  }
  const columns = [...people.values(), ...courts.values()];
  const shown = columns.find((c) => c.key === query.col) ?? columns[0];

  const link = (over: Record<string, string | null>) => {
    const q = new URLSearchParams();
    const next = { date: date === today ? null : date, ver, col: query.col ?? null, ...over };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return `/day${s ? `?${s}` : ""}`;
  };
  const dayLabel = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );

  const block = (item: DayItem) => (
    <Link
      key={`${item.kind}-${item.id}`}
      href={item.href}
      className={cn("pressable block rounded-md border-l-4 bg-sunken px-3 py-2", KIND_TINT[item.kind])}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold tabular-nums text-ink">
          {formatTime(item.startsAt, tz, locale)}–{formatTime(item.endsAt, tz, locale)}
        </span>
        <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted">{t(`kind${item.kind}`)}</span>
      </span>
      <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
      <span className="block truncate text-xs text-muted">{item.detail}</span>
    </Link>
  );

  const columnCard = (col: Column) => (
    <section key={col.key} className="card min-w-0 p-3">
      <h2 className="mb-2 truncate px-1 text-sm font-bold text-ink">{col.name}</h2>
      {col.items.length ? <div className="space-y-2">{col.items.map(block)}</div> : <p className="px-1 py-2 text-sm text-muted">{t("free")}</p>}
    </section>
  );

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />

      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={link({ date: shiftDateKey(date, -1), col: null })} className="pressable flex size-10 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-soft)]" aria-label={t("prev")}>
          <Icon name="chevronLeft" className="size-5" />
        </Link>
        <div className="min-w-0 text-center">
          <p className="truncate text-base font-bold text-ink first-letter:uppercase">{dayLabel}</p>
          {date !== today && (
            <Link href={link({ date: null, col: null })} className="text-xs font-medium text-accent">
              {t("today")}
            </Link>
          )}
        </div>
        <Link href={link({ date: shiftDateKey(date, 1), col: null })} className="pressable flex size-10 items-center justify-center rounded-full bg-surface shadow-[var(--shadow-soft)]" aria-label={t("next")}>
          <Icon name="chevronRight" className="size-5" />
        </Link>
      </div>

      {/* What to show: everything, or one product. */}
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {[null, ...offered].map((v) => (
          <Link
            key={v ?? "all"}
            href={link({ ver: v, col: null })}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium",
              v === ver ? "bg-ink text-white" : "bg-surface text-ink-soft shadow-[var(--shadow-soft)]",
            )}
          >
            {v ? tv(`name${v}`) : t("all")}
          </Link>
        ))}
      </div>

      {columns.length === 0 ? (
        <p className="card p-6 text-center text-sm text-muted">{t("empty")}</p>
      ) : (
        <>
          {/* Phone: one column at a time, picked from the names. */}
          <div className="md:hidden">
            {columns.length > 1 && (
              <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
                {columns.map((c) => (
                  <Link
                    key={c.key}
                    href={link({ col: c.key })}
                    className={cn(
                      "max-w-[12rem] shrink-0 truncate rounded-full px-3.5 py-1.5 text-sm font-medium",
                      c.key === shown.key ? "bg-accent-soft text-accent-ink" : "bg-surface text-ink-soft shadow-[var(--shadow-soft)]",
                    )}
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            )}
            {columnCard(shown)}
          </div>
          {/* Wider screens: every column side by side. */}
          <div className="hidden gap-3 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{columns.map(columnCard)}</div>
        </>
      )}
    </>
  );
}
