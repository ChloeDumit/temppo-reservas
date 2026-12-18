"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { SubmitButton } from "@/components/ui/submit-button";
import { setVerticalsAction, type ActionState } from "./actions";

type V = "APPOINTMENTS" | "CLASSES" | "VENUES";
/* Turnos and clases live together; canchas is a product of its own. */
const TOGETHER: V[] = ["APPOINTMENTS", "CLASSES"];

/**
 * «Qué ofrecés»: turnos and clases under one roof. The main product
 * is always on; the others are switched on and off here, and switching one
 * off never deletes anything.
 */
export function VerticalsForm({ main, offered, prices }: { main: V; offered: V[]; prices: Record<V, string> }) {
  const t = useTranslations("verticals");
  const te = useTranslations("errors");
  const [state, submit] = useActionState<ActionState, FormData>(setVerticalsAction, null);
  const error = state?.error?.startsWith("verticalHasBookings")
    ? t(`hasBookings${state.error.slice("verticalHasBookings".length)}`)
    : state?.error
      ? te("generic")
      : undefined;

  return (
    <form action={submit} className="space-y-4">
      <ul className="space-y-3">
        {/* Canchas only while it is already on, so it can be switched off. */}
        {[...TOGETHER, ...(offered.includes("VENUES") ? (["VENUES"] as V[]) : [])].map((v) => (
          <li key={v}>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                name="verticals"
                value={v}
                defaultChecked={v === main || offered.includes(v)}
                disabled={v === main}
                className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink">{t(`name${v}`)}</span>
                <span className="block text-xs text-muted">{v === main ? t("main") : t(`hint${v}`)}</span>
                {/* Each product keeps its own plan and price. */}
                {v !== main && <span className="block text-xs text-ink-soft">{t("billedApart", { price: prices[v] })}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="text-xs text-critical">{error}</p>}
      {state?.ok && <p className="text-xs text-positive">{t("saved")}</p>}
      <SubmitButton pendingLabel={t("saving")}>{t("save")}</SubmitButton>
    </form>
  );
}
