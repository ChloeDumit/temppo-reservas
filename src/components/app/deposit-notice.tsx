import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/button";
import { ADMIN_ROLES } from "@/lib/auth/guards";
import type { SessionUser } from "@/lib/auth/session";
import { depositGap } from "@/lib/venues/deposit-setup";

/** Tells a club its seña cannot be paid yet, with the one tap that fixes it. */
export async function DepositNotice({ user }: { user: SessionUser }) {
  // Only whoever can open Ajustes can do anything about it.
  if (!ADMIN_ROLES.includes(user.role)) return null;
  const gap = await depositGap(user.studio);
  if (!gap) return null;

  const t = await getTranslations("depositNotice");
  const blocking = gap !== "noAccount";

  return (
    <div role="status" className="mb-5 rounded-[var(--radius-lg)] bg-caution-soft p-4">
      <p className="text-[15px] font-semibold text-ink">{t(blocking ? "noMethodTitle" : "noAccountTitle")}</p>
      <p className="mt-1 text-sm text-ink-soft">{t(blocking ? "noMethodBody" : "noAccountBody")}</p>
      <Link
        href={gap === "noWhatsapp" ? "/settings#studio" : "/settings#transfer"}
        className={`${buttonClass("primary", "sm")} mt-3`}
      >
        {t(gap === "noWhatsapp" ? "noMethodWhatsapp" : gap === "noMethod" ? "noMethodTransfer" : "noAccount")}
      </Link>
    </div>
  );
}
