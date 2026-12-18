import { cn } from "@/lib/cn";
import { Icon } from "./icon";

const COLORS = ["var(--color-accent)", "var(--color-sun)", "var(--color-positive)", "#f9c6d3", "var(--color-clases)"];

/** A one-off burst of confetti, pure CSS, behind a big tick in the business colour. */
export function CelebrationBadge({ className }: { className?: string }) {
  const pieces = Array.from({ length: 18 }, (_, i) => ({
    left: `${(i * 53) % 100}%`,
    delay: `${(i % 6) * 0.08}s`,
    drift: `${((i * 37) % 60) - 30}px`,
    color: COLORS[i % COLORS.length],
    rotate: (i * 47) % 180,
  }));
  return (
    <div className={cn("relative mx-auto h-24 w-full max-w-xs", className)} aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{ left: p.left, animationDelay: p.delay, backgroundColor: p.color, rotate: `${p.rotate}deg`, ["--drift" as string]: p.drift }}
        />
      ))}
      <span className="absolute left-1/2 top-2 flex size-20 -translate-x-1/2 items-center justify-center rounded-full bg-accent text-white shadow-[var(--shadow-lift)] ring-8 ring-accent-soft">
        <Icon name="check" className="size-10" />
      </span>
    </div>
  );
}
