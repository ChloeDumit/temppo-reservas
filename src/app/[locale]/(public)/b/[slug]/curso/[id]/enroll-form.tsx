"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { enrollAction, type EnrollState } from "./actions";

/** Name, phone, and (optionally) an email: all it takes to hold a place. */
export function EnrollForm({ slug, courseId, cta }: { slug: string; courseId: string; cta: string }) {
  const t = useTranslations("coursePublic");
  const [state, submit] = useActionState<EnrollState, FormData>(enrollAction, null);
  const error = state?.error
    ? ({
        FULL: t("errFull"),
        CLOSED: t("errClosed"),
        NOT_FOUND: t("errClosed"),
        ALREADY: t("errAlready"),
        phone: t("errPhone"),
        email: t("errEmail"),
        name: t("errName"),
      } as Record<string, string>)[state.error] ?? t("errGeneric")
    : null;

  return (
    <form action={submit} className="space-y-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="courseId" value={courseId} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <Field label={t("name")}>
        <Input name="name" required minLength={2} maxLength={80} autoComplete="name" />
      </Field>
      <Field label={t("phone")} hint={t("phoneHint")}>
        <Input name="phone" type="tel" required inputMode="tel" autoComplete="tel" placeholder="099 123 456" />
      </Field>
      <Field label={t("email")}>
        <Input name="email" type="email" autoComplete="email" />
      </Field>
      {error && <p className="text-sm text-critical">{error}</p>}
      <SubmitButton className="w-full" pendingLabel={t("sending")}>
        {cta}
      </SubmitButton>
    </form>
  );
}
