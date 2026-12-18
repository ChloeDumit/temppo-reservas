import { cn } from "@/lib/cn";
import { Icon } from "./icon";

/*
  The attendance card as she sees it: a row of stamps in the business colour,
  the last one a gift, and the prize in words. The same card is shown to the
  client (Mis clases, her booking) and to the business (her ficha, Ajustes).
*/
export function StampCard({
  stamps,
  needed,
  reward,
  title,
  caption,
  className,
}: {
  stamps: number;
  needed: number;
  /** "1 clase de regalo" */
  reward: string;
  /** "Tu tarjeta" */
  title: string;
  /** "Te faltan 3 para tu premio" */
  caption: string;
  className?: string;
}) {
  // Rows of five read like a punch card; ten fits two rows on a 320px phone.
  const cols = needed <= 6 ? needed : needed <= 10 ? 5 : 6;
  return (
    <section className={cn("overflow-hidden rounded-[var(--radius-lg)] border border-accent/20 bg-accent-soft", className)}>
      <div className="flex items-end justify-between gap-3 px-4 pt-4">
        <p className="min-w-0 text-xs font-semibold uppercase tracking-[0.14em] text-accent">{title}</p>
        <p className="shrink-0 font-display text-[26px] font-extrabold leading-none tracking-tight text-ink tabular-nums">
          {stamps}
          <span className="text-ink-soft">/{needed}</span>
        </p>
      </div>
      <p className="mx-4 mt-3 flex items-center gap-2 rounded-[var(--radius-md)] bg-surface px-3 py-2 text-sm font-semibold text-ink shadow-[var(--shadow-soft)]">
        <Icon name="gift" className="size-4 shrink-0 text-accent" />
        <span className="min-w-0">{reward}</span>
      </p>
      <ol
        className="grid gap-2 px-4 py-4 sm:max-w-md"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        aria-label={`${stamps} / ${needed}`}
      >
        {Array.from({ length: needed }, (_, i) => {
          const done = i < stamps;
          const last = i === needed - 1;
          return (
            <li
              key={i}
              className={cn(
                "mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full",
                done ? "bg-accent text-white shadow-[var(--shadow-soft)]" : "border-2 border-dashed border-accent/35 bg-surface/70 text-accent/50",
              )}
            >
              {last ? (
                <Icon name="gift" className="size-1/2" />
              ) : done ? (
                <Icon name="check" className="size-1/2" />
              ) : (
                <span className="text-[11px] font-semibold tabular-nums">{i + 1}</span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="border-t border-accent/15 bg-surface/60 px-4 py-2.5 text-sm text-ink-soft">{caption}</p>
    </section>
  );
}
