import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
  "Tu día": the dark card at the top of the home screen, the same ink green as
  the day board on the landing. A bold headline with the count for today, then
  what comes next and one button to act on it. When nothing is booked it says
  so and offers the one thing worth doing (sharing the link).
*/

export type DayCardNext = {
  /** "15:30" */
  time: string;
  /** Who or what: the client, the class, the court. */
  title: string;
  /** Service, staff, spots, price… one short line. */
  detail?: string;
  /** A short warning on its own pill: "Falta la seña". */
  flag?: string;
  /** "Ahora" or "Próximo". */
  badge?: string;
};

export function DayCard({
  eyebrow,
  headline,
  sub,
  next,
  action,
  className,
}: {
  eyebrow: string;
  headline: string;
  sub?: string;
  next?: DayCardNext | null;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative mb-4 overflow-hidden rounded-[var(--radius-lg)] bg-cocoa px-5 py-5 text-white shadow-[var(--shadow-lift)] sm:px-6",
        className,
      )}
    >
      {/* A soft glow in the business colour, top right. */}
      <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-accent opacity-25 blur-3xl" />
      <div className="relative">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/60">{eyebrow}</p>
        <p className="mt-1 font-display text-[30px] font-extrabold leading-[1.05] tracking-tight sm:text-[40px]">{headline}</p>
        {sub && <p className="mt-1 text-sm text-white/70">{sub}</p>}

        {next && (
          <div className="mt-4 flex items-center gap-4 rounded-[var(--radius-md)] bg-white/[0.08] px-4 py-3 ring-1 ring-white/10">
            <span className="shrink-0 font-display text-2xl font-extrabold tabular-nums text-sun">{next.time}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate font-semibold">{next.title}</span>
                {next.badge && (
                  <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">{next.badge}</span>
                )}
              </span>
              {next.detail && <span className="block truncate text-sm text-white/70">{next.detail}</span>}
              {next.flag && (
                <span className="mt-1 inline-block rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold">{next.flag}</span>
              )}
            </span>
          </div>
        )}

        {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
      </div>
    </section>
  );
}

/** The light pill button that sits on the dark card. */
export const dayCardButton =
  "pressable inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-ink hover:bg-white/90";
/** The quieter one beside it. */
export const dayCardGhost =
  "pressable inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/10";
