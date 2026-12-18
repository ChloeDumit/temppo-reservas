import type { ReactNode } from "react";
import { Mascot } from "@/components/brand";

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-3 gap-y-3">
      <div className="min-w-0">
        {/* Smaller on a phone: the tab bar already says where you are. */}
        <h1 className="text-[26px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-4xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Nothing here yet: the mascot, one line, and the one thing to do about it,
 * instead of a page of zeros.
 */
export function EmptyState({
  message,
  title,
  action,
  mascot = true,
}: {
  message: string;
  title?: string;
  action?: ReactNode;
  mascot?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      {mascot && <Mascot size={64} className="mb-1 opacity-90" />}
      {title && <p className="font-display text-lg font-bold text-ink">{title}</p>}
      <p className="max-w-xs text-sm text-muted">{message}</p>
      {action}
    </div>
  );
}

/** Small caps label that groups a run of rows, iOS-settings style. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted">
      {children}
    </h2>
  );
}
