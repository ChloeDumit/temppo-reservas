"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * One block of Ajustes, folded by default so the page reads as a list of
 * what can be set. Opens itself when the URL points at it (#team, a link
 * from elsewhere in the app) and stays a plain <details>, so it works
 * before the page hydrates.
 */
export function SettingsPanel({
  id,
  title,
  hint,
  status,
  children,
}: {
  id: string;
  title: string;
  /** One line under the title: what is inside. */
  hint?: string;
  /** A short state on the right: «Activo», «Conectado». */
  status?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const openIfTarget = () => {
      if (window.location.hash === `#${id}` && ref.current) {
        ref.current.open = true;
        ref.current.scrollIntoView({ block: "start" });
      }
    };
    openIfTarget();
    window.addEventListener("hashchange", openIfTarget);
    return () => window.removeEventListener("hashchange", openIfTarget);
  }, [id]);

  return (
    <details ref={ref} id={id} className="card group scroll-mt-20">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-ink">{title}</span>
          {hint && <span className="mt-0.5 block text-sm text-muted">{hint}</span>}
        </span>
        {status && <span className="shrink-0">{status}</span>}
        <svg
          viewBox="0 0 24 24"
          className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}
