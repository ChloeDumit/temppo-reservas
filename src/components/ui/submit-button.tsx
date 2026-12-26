"use client";

import { useFormStatus } from "react-dom";
import { Button } from "./button";
import { Spinner } from "./spinner";

export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  size = "md",
  className,
  name,
  value,
  busy = false,
}: {
  /** For a form submitted by hand, which useFormStatus cannot see. */
  busy?: boolean;
  children: React.ReactNode;
  /** Sent with the form when this button submits it — a second action on the same form. */
  name?: string;
  value?: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  className?: string;
}) {
  const status = useFormStatus();
  const pending = status.pending || busy;

  return (
    <Button type="submit" variant={variant} size={size} className={className} disabled={pending} name={name} value={value}>
      {/*
        A spinner alongside the label, not instead of it. Swapping the text
        alone left the button looking merely disabled, which reads as broken
        rather than busy.
      */}
      {pending && <Spinner size={16} />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
