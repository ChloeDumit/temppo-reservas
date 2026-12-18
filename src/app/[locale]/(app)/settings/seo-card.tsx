"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestExtraAction, updateSeoAction, type ActionState } from "./actions";

/**
 * "Tu página en Google" in Ajustes. With the extra on: what the page says and
 * the link to paste in Google. Without it: what it does, and a button that
 * asks the platform to turn it on.
 */
export function SeoCard({
  on,
  url,
  values,
}: {
  on: boolean;
  url: string;
  values: { about: string; seoArea: string; instagram: string };
}) {
  const t = useTranslations("seoPage");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [state, submit] = useActionState<ActionState, FormData>(updateSeoAction, null);
  const [asked, ask] = useActionState<ActionState, FormData>(requestExtraAction, null);

  if (!on) {
    return (
      <div className="space-y-3">
        <Badge tone="accent">{t("extraBadge")}</Badge>
        <p className="text-sm text-ink-soft">{t("pitch")}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
          <li>{t("pitch1")}</li>
          <li>{t("pitch2")}</li>
          <li>{t("pitch3")}</li>
        </ul>
        {asked?.ok ? (
          <p className="text-sm text-positive">{t("asked")}</p>
        ) : (
          <form action={ask}>
            <input type="hidden" name="extra" value="seo" />
            <SubmitButton size="sm" pendingLabel={tc("saving")}>
              {t("ask")}
            </SubmitButton>
          </form>
        )}
      </div>
    );
  }

  const error = state?.error === "instagram" ? t("badInstagram") : state?.error ? te("generic") : undefined;

  return (
    <form action={submit} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="positive">{t("on")}</Badge>
        <a href={url} target="_blank" rel="noreferrer" className="min-w-0 break-all text-sm font-medium text-accent underline">
          {url.replace(/^https?:\/\//, "")}
        </a>
      </div>
      <Field label={t("aboutLabel")} hint={t("aboutHint")}>
        <Textarea name="about" rows={4} maxLength={400} defaultValue={values.about} placeholder={t("aboutPlaceholder")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("areaLabel")} hint={t("areaHint")}>
          <Input name="seoArea" maxLength={80} defaultValue={values.seoArea} placeholder={t("areaPlaceholder")} />
        </Field>
        <Field label={t("igLabel")} error={state?.error === "instagram" ? error : undefined}>
          <Input name="instagram" maxLength={60} defaultValue={values.instagram} placeholder="@tunegocio" autoCapitalize="none" />
        </Field>
      </div>
      <div className="rounded-xl bg-sunken p-3 text-xs text-ink-soft">
        <p className="font-medium text-ink">{t("gbpTitle")}</p>
        <p className="mt-1">{t("gbpHint")}</p>
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel={tc("saving")}>{tc("save")}</SubmitButton>
        {state?.ok && <span className="text-sm text-positive">{tc("saved")}</span>}
        {error && state?.error !== "instagram" && <span className="text-sm text-critical">{error}</span>}
      </div>
    </form>
  );
}
