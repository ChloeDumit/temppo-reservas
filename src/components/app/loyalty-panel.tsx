import { getTranslations } from "next-intl/server";
import type { Studio } from "@/generated/prisma/client";
import { syncLoyalty, rewardLabel } from "@/lib/loyalty";
import { formatDate } from "@/lib/dates";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StampCard } from "./stamp-card";
import { Icon } from "./icon";
import { markRewardDeliveredAction } from "@/app/[locale]/(app)/loyalty/actions";

/**
 * A client's attendance card on her ficha: how far along she is, and every
 * prize she has won, with the gifts still to hand over first.
 */
export async function LoyaltyPanel({
  studio,
  clientId,
  locale,
  className,
}: {
  studio: Pick<Studio, "id" | "vertical" | "locale" | "timezone">;
  clientId: string;
  locale: string;
  className?: string;
}) {
  const card = await syncLoyalty(studio.id, clientId);
  if (!card) return null;
  const t = await getTranslations("loyalty");
  const rewards = [...card.rewards].sort((a, b) => Number(Boolean(a.deliveredAt)) - Number(Boolean(b.deliveredAt)) || b.seq - a.seq);

  return (
    <div className={className}>
      <StampCard
        stamps={card.stamps}
        needed={card.needed}
        reward={rewardLabel(card.program, studio.vertical, studio.locale)}
        title={t("title")}
        caption={t("toGoOwner", { count: card.needed - card.stamps })}
      />
      {rewards.length > 0 && (
        <Card className="mt-3">
          <CardHeader title={t("rewardsTitle")} />
          <ul className="divide-y divide-line">
            {rewards.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Icon name="gift" className="size-5 shrink-0 text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{r.label}</span>
                  <span className="block text-xs text-muted">
                    {formatDate(r.createdAt, studio.timezone, locale)}
                    {r.couponCode ? ` · ${t("couponHint", { code: r.couponCode })}` : ""}
                    {r.kind === "CREDIT" ? ` · ${t("creditDone")}` : ""}
                  </span>
                </span>
                {/* Classes and coupons reach her on their own; only a gift is handed over. */}
                {r.kind !== "GIFT" ? null : r.deliveredAt ? (
                  <Badge tone="positive">{t("delivered")}</Badge>
                ) : (
                  <form action={markRewardDeliveredAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <Button type="submit" size="sm">
                      {t("markDelivered")}
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
