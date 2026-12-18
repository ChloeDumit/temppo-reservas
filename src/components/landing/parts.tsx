import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * The marketing pages' header, on the soft hero band. Brand left; on a
 * phone the nav takes its own full-width row so nothing scrolls sideways.
 */
export async function LandingHeader({ registerHref = "/register", pricesHref }: { registerHref?: string; pricesHref?: string }) {
  const t = await getTranslations("hub");
  return (
    <header className="bg-blush text-ink">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
        <Link href="/" aria-label="Temppo">
          <LandingBrand />
        </Link>
        <nav className="flex w-full items-center gap-1 sm:w-auto sm:gap-2">
          {pricesHref && (
            // Below 360px the three don't fit beside each other; the prices are a scroll away.
            <a href={pricesHref} className="pressable touch-target inline-flex flex-1 items-center max-[359px]:hidden justify-center rounded-full px-3 text-sm font-semibold text-ink-soft sm:flex-none sm:hover:text-ink">
              {t("prices")}
            </a>
          )}
          <Link href="/login" className="pressable touch-target inline-flex flex-1 items-center justify-center rounded-full px-3 text-sm font-semibold text-ink-soft sm:flex-none sm:hover:text-ink">
            {t("login")}
          </Link>
          <Link href={registerHref} className={buttonClass("primary", "sm", "flex-1 font-semibold sm:flex-none")}>
            {t("tryFree")}
          </Link>
        </nav>
      </div>
    </header>
  );
}

export async function LandingFooter() {
  const t = await getTranslations("hub");
  const tc = await getTranslations("common");
  return (
    <footer className="bg-cocoa text-paper/70">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <LandingBrand />
          <p className="mt-3 max-w-xs text-sm leading-relaxed">{t("footerLine")}</p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-paper">{t("footerFor")}</p>
          <Link href="/turnos" className="block sm:hover:text-paper">{t("doorTurnos")}</Link>
          <Link href="/clases" className="block sm:hover:text-paper">{t("doorClases")}</Link>
          <Link href="/canchas" className="block sm:hover:text-paper">{t("doorCanchas")}</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold text-paper">Temppo</p>
          <Link href="/login" className="block sm:hover:text-paper">{t("login")}</Link>
          <Link href="/privacy" className="block sm:hover:text-paper">{tc("privacy")}</Link>
          <p>© {new Date().getFullYear()} TEMPPO SAS</p>
        </div>
      </div>
    </footer>
  );
}

export function Section({
  id,
  className,
  children,
  tone = "paper",
}: {
  id?: string;
  className?: string;
  children: ReactNode;
  tone?: "paper" | "sunken" | "ink" | "accent";
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-4",
        tone === "sunken" && "bg-sunken",
        tone === "ink" && "bg-cocoa text-paper",
        tone === "accent" && "bg-accent text-white",
      )}
    >
      <div className={cn("mx-auto max-w-6xl px-5 py-16 sm:py-24", className)}>{children}</div>
    </section>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-sm font-bold uppercase tracking-[0.14em] text-accent", className)}>{children}</p>;
}

export function H2({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn("max-w-3xl text-balance text-3xl font-extrabold leading-[1.05] sm:text-5xl", className)}>{children}</h2>;
}

/** The landings' big call to action: larger than the app's buttons at every width. */
export const bigCta =
  "pressable inline-flex min-h-13 select-none items-center justify-center whitespace-nowrap rounded-full bg-accent px-7 text-base font-bold text-white shadow-[0_6px_24px_color-mix(in_srgb,var(--color-accent)_30%,transparent)] active:bg-accent-hover sm:hover:bg-accent-hover";

/**
 * Temppo's lockup in the rebrand's colours, for the marketing pages only:
 * the mascot (its colours come from the --mascot-* variables on .landing)
 * and "temppo" in temppo.uy's rounded face. The app keeps its own mark.
 */
export function LandingBrand({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 text-2xl">
      <LandingMascot size={size} />
      <span
        style={{ fontFamily: "var(--font-brand-face), ui-rounded, system-ui, sans-serif", fontWeight: 500 }}
        className="leading-none tracking-tight text-accent"
      >
        temppo
      </span>
    </span>
  );
}

export function LandingMascot({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 240 240" fill="none" className={cn("shrink-0", className)} aria-hidden>
      <g transform="translate(-9,-4)">
        <path d="M170 62 A34 34 0 1 1 174 114" fill="none" stroke="var(--mascot-tail)" strokeWidth="15" strokeLinecap="round" />
        <circle cx="110" cy="112" r="88" fill="var(--mascot-body)" />
        <path d="M35 158 Q110 136 185 158 A88 88 0 0 1 35 158 Z" fill="var(--mascot-shade)" />
        <ellipse cx="78" cy="192" rx="26" ry="14" fill="var(--mascot-body)" />
        <ellipse cx="146" cy="192" rx="26" ry="14" fill="var(--mascot-body)" />
        <circle cx="74" cy="104" r="10" fill="var(--mascot-blush)" opacity="0.6" />
        <ellipse cx="130" cy="86" rx="29" ry="32" fill="#FFFFFF" />
        <circle cx="134" cy="90" r="18" fill="var(--mascot-ink)" />
        <circle cx="141" cy="81" r="6" fill="#FFFFFF" />
        <path d="M78 120 Q104 142 130 124" fill="none" stroke="var(--mascot-ink)" strokeWidth="9" strokeLinecap="round" />
        <g transform="rotate(-7 168 176)">
          <rect x="128" y="139" width="88" height="84" rx="13" fill="var(--mascot-ink)" opacity="0.18" />
          <rect x="146" y="126" width="8" height="14" rx="4" fill="var(--mascot-ink)" />
          <rect x="182" y="126" width="8" height="14" rx="4" fill="var(--mascot-ink)" />
          <rect x="124" y="134" width="88" height="84" rx="13" fill="var(--mascot-shade)" />
          <path d="M124 154 h88 v51 a13 13 0 0 1 -13 13 h-62 a13 13 0 0 1 -13 -13 z" fill="#FFFFFF" />
          <text x="168" y="201" textAnchor="middle" fontFamily="Nunito, Trebuchet MS, sans-serif" fontSize="44" fontWeight="800" fill="var(--mascot-ink)">
            17
          </text>
        </g>
      </g>
    </svg>
  );
}
