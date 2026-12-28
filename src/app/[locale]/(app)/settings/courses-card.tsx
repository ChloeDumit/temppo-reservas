"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestExtraAction, setPaidExtraAction, type ActionState } from "./actions";

/**
 * «Cursos» in Ajustes: what it does and what it costs on top of the plan.
 * Where the app bills the business (Temppo Beauty) she turns it on or off
 * herself and it goes on her monthly payment; elsewhere she asks for it.
 */
export function CoursesCard({
  on,
  price,
  canBuy,
  included = 0,
}: {
  on: boolean;
  price: string;
  canBuy: boolean;
  /** Courses at a time her plan includes: 0 none (the paid extra), null without limit. */
  included?: number | null;
}) {
  const t = useTranslations("coursesExtra");
  const tc = useTranslations("common");
  const [asked, ask] = useActionState<ActionState, FormData>(requestExtraAction, null);
  const [state, set] = useActionState<ActionState, FormData>(setPaidExtraAction, null);
  const [confirmOff, setConfirmOff] = useState(false);

  // Equipo and Salón: part of the plan, nothing to buy or cancel.
  if (included !== 0) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Badge tone="positive">{t("includedBadge")}</Badge>
        </div>
        <p className="text-sm text-ink-soft">{included === null ? t("includedUnlimited") : t("includedOne", { count: included })}</p>
        <Link href="/courses" className="inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
          {t("open")}
        </Link>
        {included !== null && <p className="text-xs text-muted">{t("includedUpsell")}</p>}
      </div>
    );
  }

  if (on) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Badge tone="positive">{t("on")}</Badge>
          <span className="whitespace-nowrap text-sm text-muted">{t("priceOn", { price })}</span>
        </div>
        <Link href="/courses" className="inline-block text-sm font-medium text-accent underline-offset-4 hover:underline">
          {t("open")}
        </Link>
        {canBuy &&
          (confirmOff ? (
            <form action={set} className="space-y-2 rounded-[var(--radius-md)] bg-sunken p-3">
              <input type="hidden" name="extra" value="courses" />
              <input type="hidden" name="on" value="0" />
              <p className="text-sm text-ink-soft">{t("offConfirm")}</p>
              <div className="flex flex-wrap gap-2">
                <SubmitButton size="sm" variant="danger" pendingLabel={tc("saving")}>
                  {t("offYes")}
                </SubmitButton>
                <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmOff(false)}>
                  {t("offNo")}
                </Button>
              </div>
            </form>
          ) : (
            <button type="button" onClick={() => setConfirmOff(true)} className="block text-xs font-medium text-muted underline-offset-4 hover:underline">
              {t("off")}
            </button>
          ))}
        {state?.error && <p className="text-sm text-critical">{t("error")}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="accent">{t("extraBadge")}</Badge>
        <span className="whitespace-nowrap text-sm font-medium text-ink">{t("price", { price })}</span>
      </div>
      <p className="text-sm text-ink-soft">{t("pitch")}</p>
      <p className="text-xs text-muted">{t("alsoIncluded")}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
        <li>{t("pitch1")}</li>
        <li>{t("pitch2")}</li>
        <li>{t("pitch3")}</li>
      </ul>
      {canBuy ? (
        <form action={set} className="space-y-2">
          <input type="hidden" name="extra" value="courses" />
          <input type="hidden" name="on" value="1" />
          <SubmitButton size="sm" pendingLabel={tc("saving")}>
            {t("buy", { price })}
          </SubmitButton>
          <p className="text-xs text-muted">{t("buyNote")}</p>
          {state?.error && <p className="text-sm text-critical">{t("error")}</p>}
        </form>
      ) : asked?.ok ? (
        <p className="text-sm text-positive">{t("asked")}</p>
      ) : (
        <form action={ask}>
          <input type="hidden" name="extra" value="courses" />
          <SubmitButton size="sm" pendingLabel={tc("saving")}>
            {t("ask")}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
