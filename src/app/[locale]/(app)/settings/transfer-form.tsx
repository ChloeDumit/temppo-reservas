"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateTransferAction, type ActionState } from "./actions";

/** The account a club's señas are transferred to, as the player will read it. */
export function TransferForm({ accept, details, hasWhatsapp }: { accept: boolean; details: string; hasWhatsapp: boolean }) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [state, submit] = useActionState<ActionState, FormData>(updateTransferAction, null);

  return (
    <form action={submit} className="space-y-4">
      {!hasWhatsapp && (
        <p className="rounded-[var(--radius-md)] bg-caution-soft px-3 py-2 text-sm text-caution">{t("transferNeedsWhatsapp")}</p>
      )}
      <Field label={t("transferDetails")} hint={t("transferDetailsHint")} htmlFor="transferInstructions">
        <Textarea
          id="transferInstructions"
          name="transferInstructions"
          rows={3}
          maxLength={500}
          defaultValue={details}
          placeholder={t("transferDetailsPlaceholder")}
        />
      </Field>
      <label className="flex items-start gap-2.5 text-sm text-ink">
        <input
          type="checkbox"
          name="acceptTransfer"
          defaultChecked={accept}
          className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
        />
        <span>
          {t("transferAccept")}
          <span className="block text-xs text-muted">{t("transferAcceptHint")}</span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel={tc("saving")}>{tc("save")}</SubmitButton>
        {state?.ok && <span className="text-sm text-positive">{tc("saved")}</span>}
      </div>
    </form>
  );
}
