import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Big, bold numbers, like the landing: the figure is what she came to see.
 * Long amounts step down a size so "$ 129.600" stays on one line in half a
 * 320px phone.
 */
export function Stat({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "accent" | "positive" | "critical";
  href?: ReactNode;
}) {
  const long = typeof value === "string" && value.length > 7;
  return (
    <div className="card px-4 py-3.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p
        className={cn(
          "mt-1 whitespace-nowrap font-display font-extrabold leading-tight tracking-tight tabular-nums",
          long ? "text-[22px] sm:text-[28px]" : "text-[32px] sm:text-4xl",
          tone === "accent" && "text-accent",
          tone === "positive" && "text-positive",
          tone === "critical" && "text-critical",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      {href}
    </div>
  );
}
