import { cn } from "@/lib/cn";

/*
  The Temppo mascot in the rebrand's colours, the same one the landings wear
  (src/components/landing/parts.tsx draws it from CSS variables; here the
  colours are literal, because it is the company mark and stays constant
  when a studio sets its own accent).

  The PWA icons in public/ are still the previous artwork: scripts/icons.mjs
  rasterises them, and they change together with the app-store icons.
*/
const BODY = "#E2789C";
const SHADE = "#B8325E";
const BLUSH = "#F9C6D3";
const INK = "#17302F";
const WORDMARK = "#B8325E";

export function Mascot({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 240 240" fill="none" className={className} aria-hidden>
      {/* The inner offset centres the mascot once the calendar it holds is accounted for. */}
      <g transform="translate(-9,-4)">
        <path d="M170 62 A34 34 0 1 1 174 114" fill="none" stroke={SHADE} strokeWidth="15" strokeLinecap="round" />
        <circle cx="110" cy="112" r="88" fill={BODY} />
        <path d="M35 158 Q110 136 185 158 A88 88 0 0 1 35 158 Z" fill={SHADE} />
        <ellipse cx="78" cy="192" rx="26" ry="14" fill={BODY} />
        <ellipse cx="146" cy="192" rx="26" ry="14" fill={BODY} />
        <circle cx="74" cy="104" r="10" fill={BLUSH} opacity="0.6" />
        <ellipse cx="130" cy="86" rx="29" ry="32" fill="#FFFFFF" />
        <circle cx="134" cy="90" r="18" fill={INK} />
        <circle cx="141" cy="81" r="6" fill="#FFFFFF" />
        <path d="M78 120 Q104 142 130 124" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        {/* The day it is holding: the product in one object. */}
        <g transform="rotate(-7 168 176)">
          <rect x="128" y="139" width="88" height="84" rx="13" fill={INK} opacity="0.18" />
          <rect x="146" y="126" width="8" height="14" rx="4" fill={INK} />
          <rect x="182" y="126" width="8" height="14" rx="4" fill={INK} />
          <rect x="124" y="134" width="88" height="84" rx="13" fill={SHADE} />
          <path d="M124 154 h88 v51 a13 13 0 0 1 -13 13 h-62 a13 13 0 0 1 -13 -13 z" fill="#FFFFFF" />
          <text x="168" y="201" textAnchor="middle" fontFamily="Nunito, Trebuchet MS, sans-serif" fontSize="44" fontWeight="800" fill={INK}>
            17
          </text>
        </g>
      </g>
    </svg>
  );
}

/**
 * The lockup: the mascot and "temppo" in temppo.uy's rounded face. One name
 * for every product since the rebrand, so no product word beside it.
 */
export function Brand({
  className,
  subdued,
  mascot = true,
  mascotSize,
}: {
  className?: string;
  subdued?: boolean;
  mascot?: boolean;
  mascotSize?: number;
}) {
  const sized = /\btext-(xs|sm|base|lg|xl|\dxl)\b/.test(className ?? "");
  return (
    <span className={cn("inline-flex items-center gap-2", !sized && "text-xl", className)}>
      {mascot && <Mascot size={mascotSize ?? (subdued ? 22 : 28)} className="shrink-0" />}
      <span
        style={{ fontFamily: "var(--font-brand-face), ui-rounded, system-ui, sans-serif", fontWeight: 500, color: subdued ? undefined : WORDMARK }}
        className={cn("leading-none tracking-tight", subdued && "text-muted")}
      >
        temppo
      </span>
    </span>
  );
}

/** Just the mascot, for avatars and the mobile header. */
export function BrandMark({ className }: { className?: string }) {
  return <Mascot size={32} className={cn("shrink-0", className)} />;
}

/** Kept for existing call sites: appointment businesses wear the one Temppo mascot. */
export function BeautyMascot({ className, size = 32 }: { className?: string; size?: number }) {
  return <Mascot size={size} className={className} />;
}

/** Kept for existing call sites: renders the one Temppo lockup. */
export function BeautyWordmark({
  className,
  subdued,
  mascot = true,
  mascotSize,
}: {
  name?: string;
  className?: string;
  subdued?: boolean;
  mascot?: boolean;
  mascotSize?: number;
}) {
  return <Brand className={className} subdued={subdued} mascot={mascot} mascotSize={mascotSize ?? (subdued ? 22 : 30)} />;
}
