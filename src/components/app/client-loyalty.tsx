import { getTranslations } from "next-intl/server";
import type { Studio } from "@/generated/prisma/client";
import { rewardLabel, type LoyaltyCard } from "@/lib/loyalty";
import { StampCard } from "./stamp-card";
import { Icon } from "./icon";

const RECENT = 45 * 86_400_000;

/**
 * Her attendance card, client side: the stamps, and the prizes she can still
 * use or collect (a gift not yet handed over, a coupon from the last weeks).
 */
export async function ClientLoyalty({
  card,
  studio,
  className,
}: {
  card: LoyaltyCard;
  studio: Pick<Studio, "vertical" | "locale">;
  className?: string;
}) {
  const t = await getTranslations("loyalty");
  const now = Date.now();
  const live = card.rewards
    .filter((r) => (r.kind === "GIFT" && !r.deliveredAt) || now - r.createdAt.getTime() < RECENT)
    .reverse()
    .slice(0, 3);

  return (
    <div className={className}>
      {live.map((r) => (
        <div key={r.id} className="day-card mb-3 flex items-start gap-3 rounded-[var(--radius-lg)] px-4 py-3.5 text-white">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20">
            <Icon name="gift" className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-lg font-extrabold leading-tight">{t("won", { reward: r.label })}</span>
            <span className="block text-sm text-white/75">
              {r.couponCode
                ? t("couponHint", { code: r.couponCode })
                : r.kind === "CREDIT"
                  ? t("creditDoneClient")
                  : r.deliveredAt
                    ? t("delivered")
                    : t("toDeliver")}
            </span>
          </span>
        </div>
      ))}
      <StampCard
        stamps={card.stamps}
        needed={card.needed}
        reward={rewardLabel(card.program, studio.vertical, studio.locale)}
        title={t("yourCard")}
        caption={t("toGo", { count: card.needed - card.stamps })}
      />
    </div>
  );
}
