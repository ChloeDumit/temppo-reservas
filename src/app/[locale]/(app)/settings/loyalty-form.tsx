"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input, Select } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateLoyaltyAction, type ActionState } from "./actions";

type Kind = "CREDIT" | "DISCOUNT" | "GIFT";

/** The attendance card's rule: every how many visits, and what she wins. */
export function LoyaltyForm({
  kinds,
  values,
}: {
  kinds: Kind[];
  values: { isActive: boolean; stampsNeeded: number; rewardKind: Kind; percentOff: number | null; giftText: string | null };
}) {
  const t = useTranslations("loyalty");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [state, submit] = useActionState<ActionState, FormData>(updateLoyaltyAction, null);
  const [kind, setKind] = useState<Kind>(kinds.includes(values.rewardKind) ? values.rewardKind : kinds[0]);
  const error =
    state?.error === "loyaltyPercent" ? t("needPercent") : state?.error === "loyaltyGift" ? t("needGift") : state?.error ? te("generic") : undefined;

  return (
    <form action={submit} className="space-y-4">
      <label className="flex items-start gap-3">
        <input type="checkbox" name="isActive" defaultChecked={values.isActive} className="mt-0.5 size-5 accent-[var(--color-accent)]" />
        <span>
          <span className="block text-sm font-medium text-ink">{t("activeLabel")}</span>
          <span className="block text-xs text-muted">{t("activeHint")}</span>
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("every")} hint={t("everyHint")}>
          <Input name="stampsNeeded" type="number" min={2} max={50} required defaultValue={values.stampsNeeded} inputMode="numeric" />
        </Field>
        <Field label={t("reward")}>
          <Select name="rewardKind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {t(`kind${k}`)}
              </option>
            ))}
          </Select>
        </Field>
        {kind === "DISCOUNT" && (
          <Field label={t("percent")} error={error}>
            <Input name="percentOff" type="number" min={5} max={100} defaultValue={values.percentOff ?? 20} inputMode="numeric" />
          </Field>
        )}
        {kind === "GIFT" && (
          <Field label={t("gift")} hint={t("giftHint")} error={error} className="sm:col-span-2">
            <Input name="giftText" maxLength={80} defaultValue={values.giftText ?? ""} placeholder={t("giftPlaceholder")} />
          </Field>
        )}
      </div>
      {kind === "CREDIT" && <p className="text-xs text-muted">{t("creditHint")}</p>}
      {kind === "DISCOUNT" && <p className="text-xs text-muted">{t("discountHint")}</p>}
      {error && kind === "CREDIT" && <p className="text-xs text-critical">{error}</p>}

      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel={tc("saving")}>{tc("save")}</SubmitButton>
        {state?.ok && <span className="text-sm text-positive">{tc("saved")}</span>}
      </div>
    </form>
  );
}
