"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { requestExtraAction, type ActionState } from "./actions";

/**
 * «Cursos» in Ajustes. With the extra on: where to find it. Without it: what
 * it does, and a button that asks the platform to turn it on. No price here:
 * that is agreed with the business.
 */
export function CoursesCard({ on }: { on: boolean }) {
  const t = useTranslations("coursesExtra");
  const tc = useTranslations("common");
  const [asked, ask] = useActionState<ActionState, FormData>(requestExtraAction, null);

  if (on) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="positive">{t("on")}</Badge>
        <Link href="/courses" className="text-sm font-medium text-accent underline-offset-4 hover:underline">
          {t("open")}
        </Link>
      </div>
    );
  }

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
          <input type="hidden" name="extra" value="courses" />
          <SubmitButton size="sm" pendingLabel={tc("saving")}>
            {t("ask")}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
