"use client";

import { useActionState, useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { payCourseAction, type CourseManageState } from "./course-actions";

/** How the seña for a course place gets paid: card, or a transfer on its way. */
export function PayCourseForm({
  token,
  methods,
  email,
  surchargeLabel,
  copy,
}: {
  token: string;
  methods: { mp: boolean; transfer: boolean };
  email: string;
  /** The grossed-up total when the business passes the fee on. Null otherwise. */
  surchargeLabel: string | null;
  copy: Record<string, string>;
}) {
  const [state, action] = useActionState<CourseManageState, FormData>(payCourseAction, null);
  const [method, setMethod] = useState<"mp" | "transfer">(methods.mp ? "mp" : "transfer");

  return (
    <form action={action} className="mt-4 space-y-3">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="method" value={method} />

      {methods.mp && methods.transfer && (
        <div className="flex gap-2">
          {(["mp", "transfer"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setMethod(option)}
              className={
                option === method
                  ? "flex-1 rounded-[var(--radius-md)] border border-accent bg-accent px-3 py-2 text-sm font-medium text-white"
                  : "flex-1 rounded-[var(--radius-md)] border border-line-strong px-3 py-2 text-sm text-ink-soft"
              }
            >
              {option === "mp" ? copy.payOnline : copy.payTransfer}
            </button>
          ))}
        </div>
      )}

      {method === "mp" && (
        <Field label={copy.emailLabel}>
          <Input name="email" type="email" required autoComplete="email" defaultValue={email} />
        </Field>
      )}

      {state?.error && <p className="text-sm text-critical">{state.error === "expired" ? copy.expired : copy.generic}</p>}

      <SubmitButton className="w-full">{method === "mp" ? (surchargeLabel ?? copy.payOnline) : copy.payTransfer}</SubmitButton>
    </form>
  );
}
