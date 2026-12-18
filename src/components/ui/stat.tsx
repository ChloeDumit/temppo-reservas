import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Big, bold numbers, like the landing: the figure is what she came to see.
 * The size follows the card's own width (a container query), so "$ 129.600"
 * stays on one line whether the card is half a 320px phone or a third of it.
 * Put `statCardClass` on the card and `statValueStyle(text)` on the number.
 */
export const statCardClass = "[container-type:inline-size]";

export function statValueStyle(text: string | null, max = "2.25rem"): CSSProperties {
  // An extra-bold digit averages under 0.58em wide; never smaller than a short "12".
  const chars = Math.max(text?.length ?? 4, 3);
  return { fontSize: `min(${max}, ${(100 / (chars * 0.58)).toFixed(1)}cqw)` };
}

export const statValueClass = "whitespace-nowrap font-display font-extrabold leading-tight tracking-tight tabular-nums";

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
  const text = typeof value === "string" || typeof value === "number" ? String(value) : null;
  return (
    <div className="card px-4 py-3.5">
      <div className={statCardClass}>
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <p
          className={cn(
            "mt-1",
            statValueClass,
            tone === "accent" && "text-accent",
            tone === "positive" && "text-positive",
            tone === "critical" && "text-critical",
          )}
          style={statValueStyle(text)}
        >
          {value}
        </p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
        {href}
      </div>
    </div>
  );
}
