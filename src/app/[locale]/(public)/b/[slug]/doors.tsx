import { getTranslations } from "next-intl/server";
import type { Studio } from "@/generated/prisma/client";
import type { Vertical } from "@/generated/prisma/enums";
import { Link } from "@/i18n/navigation";
import { db } from "@/lib/db";
import { ensureInstances } from "@/lib/classes";
import { addDays, formatTime } from "@/lib/dates";
import { buttonClass } from "@/components/ui/button";
import { Icon } from "@/components/app/icon";

/*
  The one booking link of a business with more than one product: what do you
  want to book? Each door leads to that product's own flow, at the links it
  always had (/b for a turno, /t for a trial class, /r for a court), so a link
  shared before the business combined keeps working as it did.
*/

const ICON: Record<Vertical, string> = { APPOINTMENTS: "spark", CLASSES: "users", VENUES: "court" };

export async function Doors({ slug, kinds }: { slug: string; kinds: Vertical[] }) {
  const t = await getTranslations("bookDoors");
  const href: Record<Vertical, string> = {
    APPOINTMENTS: `/b/${slug}?que=turnos`,
    CLASSES: `/b/${slug}?que=clases`,
    VENUES: `/r/${slug}`,
  };
  return (
    <section>
      <h2 className="mb-3 text-center text-lg font-bold text-ink">{t("question")}</h2>
      <ul className="space-y-3">
        {kinds.map((k) => (
          <li key={k}>
            <Link
              href={href[k]}
              className="pressable flex items-center gap-4 rounded-[var(--radius-lg)] bg-surface p-4 shadow-[var(--shadow-soft)]"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Icon name={ICON[k]} className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-ink">{t(`door${k}`)}</span>
                <span className="block text-sm text-muted">{t(`doorHint${k}`)}</span>
              </span>
              <Icon name="chevronRight" className="size-5 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The class door: this week's classes with room, a trial class, or sign in. */
export async function ClassesDoor({ studio, locale }: { studio: Studio; locale: string }) {
  const t = await getTranslations("bookDoors");
  await ensureInstances(studio);
  const now = new Date();
  const classes = await db.classInstance.findMany({
    where: { studioId: studio.id, status: "SCHEDULED", startsAt: { gt: now, lte: addDays(now, 7) } },
    orderBy: { startsAt: "asc" },
    take: 40,
    include: {
      instructor: { include: { user: { select: { name: true } } } },
      _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } },
    },
  });
  const day = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: studio.timezone });
  const groups = new Map<string, typeof classes>();
  for (const c of classes) {
    const key = day.format(c.startsAt);
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }

  return (
    <section className="space-y-5">
      <Link href={`/b/${studio.slug}`} className="inline-flex items-center gap-1 text-sm font-medium text-ink-soft">
        <Icon name="chevronLeft" className="size-4" />
        {t("back")}
      </Link>
      <h2 className="text-lg font-bold text-ink">{t("classesTitle")}</h2>

      {classes.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] bg-surface p-5 text-center text-sm text-muted shadow-[var(--shadow-soft)]">
          {t("classesEmpty")}
        </p>
      ) : (
        [...groups.entries()].map(([label, list]) => (
          <div key={label}>
            <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted first-letter:uppercase">{label}</p>
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] bg-surface shadow-[var(--shadow-soft)]">
              {list.map((c) => {
                const left = c.capacity - c._count.bookings;
                return (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-ink">
                      {formatTime(c.startsAt, studio.timezone, locale)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{c.name}</span>
                      {c.instructor && <span className="block truncate text-xs text-muted">{c.instructor.user.name}</span>}
                    </span>
                    <span className={left > 0 ? "shrink-0 text-xs text-ink-soft" : "shrink-0 text-xs font-medium text-caution"}>
                      {left > 0 ? t("spots", { count: left }) : t("full")}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <Link href={`/t/${studio.slug}`} className={buttonClass("primary", "md", "w-full")}>
          {t("trial")}
        </Link>
        <Link href="/login" className={buttonClass("secondary", "md", "w-full")}>
          {t("signIn")}
        </Link>
      </div>
      <p className="text-center text-xs text-muted">{t("classesHint")}</p>
    </section>
  );
}
