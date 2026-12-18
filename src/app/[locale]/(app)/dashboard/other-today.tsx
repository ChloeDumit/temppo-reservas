import { getTranslations } from "next-intl/server";
import type { Vertical } from "@/generated/prisma/enums";
import { Link } from "@/i18n/navigation";
import { Card } from "@/components/ui/card";
import { SectionLabel } from "@/components/ui/page-header";
import { Icon } from "@/components/app/icon";
import { addDays, formatTime, startOfDayInZone } from "@/lib/dates";
import { dayItems } from "@/lib/day-items";

/*
  A business with more than one product starts from the home of its main one;
  this card brings in today from the others, so nothing on its day is a menu
  away. Only what is left of today, soonest first.
*/
export async function OtherToday({
  studio,
  kinds,
  locale,
  personId,
}: {
  studio: { id: string; timezone: string };
  kinds: Vertical[];
  locale: string;
  /** A professional or teacher sees only her own. */
  personId?: string;
}) {
  if (!kinds.length) return null;
  const t = await getTranslations("verticals");
  const now = new Date();
  const dayStart = startOfDayInZone(now, studio.timezone);
  const items = (await dayItems(studio.id, kinds, dayStart, addDays(dayStart, 1), { personId, locale })).filter(
    (i) => i.endsAt > now,
  );

  return (
    <section className="mt-6">
      <SectionLabel>{t("todayOthers")}</SectionLabel>
      <Card className="divide-y divide-line">
        {items.length === 0 ? (
          <p className="px-4 py-4 text-sm text-muted">{t("todayNothing")}</p>
        ) : (
          items.slice(0, 8).map((item) => (
            <Link key={`${item.kind}-${item.id}`} href={item.href} className="pressable-row flex items-center gap-3 px-4 py-3">
              <span className="w-12 shrink-0 text-sm font-semibold tabular-nums text-ink">
                {formatTime(item.startsAt, studio.timezone, locale)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                <span className="block truncate text-xs text-muted">
                  {t(`name${item.kind}`)} · {item.personName ? `${item.personName} · ` : ""}
                  {item.detail}
                </span>
              </span>
              <Icon name="chevronRight" className="size-4 shrink-0 text-muted" />
            </Link>
          ))
        )}
      </Card>
    </section>
  );
}
