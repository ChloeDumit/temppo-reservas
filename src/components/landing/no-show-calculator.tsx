"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { money } from "./rubros";

/** Weeks in a month, on average: 52 / 12. */
const WEEKS = 4.33;
const SHARES = [20, 30, 50];

/**
 * "Lo que la seña te devuelve": the visitor's own price and no-shows, what
 * those cost a month, and how much of it a seña brings back, since someone
 * who doesn't come still paid it. Then how many no-shows pay for Temppo.
 */
export function NoShowCalculator({ planPrice }: { planPrice: number }) {
  const t = useTranslations("turnos");
  const [price, setPrice] = useState(900);
  const [perWeek, setPerWeek] = useState(1);
  const [share, setShare] = useState(30);

  const safePrice = Number.isFinite(price) && price > 0 ? price : 0;
  const round = (n: number) => Math.round(n / 10) * 10;
  const lost = round(safePrice * perWeek * WEEKS);
  const deposit = round((safePrice * share) / 100);
  const recovered = round((lost * share) / 100);
  const pays = deposit > 0 ? Math.max(1, Math.ceil(planPrice / deposit)) : null;

  return (
    <div className="grid gap-6 rounded-[var(--radius-xl)] border border-line bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-8 md:grid-cols-2 md:gap-10">
      <div className="min-w-0 space-y-6">
        <label className="block">
          <span className="text-sm font-semibold text-ink-soft">{t("calcPrice")}</span>
          <span className="mt-2 flex min-h-12 items-center rounded-xl border border-line-strong bg-paper px-4 focus-within:border-accent">
            <span className="text-lg font-semibold text-muted">$</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={50}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="w-full min-w-0 bg-transparent px-2 text-lg font-semibold tabular-nums outline-none"
            />
          </span>
        </label>
        <label className="block">
          <span className="flex items-baseline justify-between gap-3 text-sm font-semibold text-ink-soft">
            <span>{t("calcNoShows")}</span>
            <span className="whitespace-nowrap font-display text-2xl font-bold tabular-nums text-ink">{perWeek}</span>
          </span>
          <input
            type="range"
            min={0}
            max={10}
            value={perWeek}
            onChange={(e) => setPerWeek(Number(e.target.value))}
            className="mt-3 w-full accent-[var(--color-accent)]"
          />
          <span className="mt-1 block text-xs text-muted">{t("calcNoShowsHint")}</span>
        </label>
        <fieldset>
          <legend className="text-sm font-semibold text-ink-soft">{t("calcShare")}</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {SHARES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={s === share}
                onClick={() => setShare(s)}
                className={cn(
                  "pressable min-h-11 rounded-xl border text-sm font-semibold tabular-nums",
                  s === share ? "border-accent bg-accent-soft text-accent-hover" : "border-line-strong bg-paper text-ink-soft",
                )}
              >
                {s}%
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="flex min-w-0 flex-col justify-center gap-4" aria-live="polite">
        <div className="rounded-[var(--radius-lg)] bg-sunken p-5">
          <p className="text-sm font-semibold text-ink-soft">{t("calcLost")}</p>
          <p className="mt-1 whitespace-nowrap font-display text-3xl font-extrabold tabular-nums text-ink sm:text-4xl">
            {money(lost)} <span className="text-base font-semibold text-muted">{t("calcPerMonth")}</span>
          </p>
        </div>
        <div className="rounded-[var(--radius-lg)] bg-money-soft p-5">
          <p className="text-sm font-semibold text-money">{t("calcRecovered", { share })}</p>
          <p className="mt-1 whitespace-nowrap font-display text-3xl font-extrabold tabular-nums text-money sm:text-4xl">
            {money(recovered)} <span className="text-base font-semibold">{t("calcPerMonth")}</span>
          </p>
        </div>
        <p className="text-[15px] leading-relaxed text-ink-soft">
          {pays === null ? t("calcNoPrice") : t("calcPays", { plan: money(planPrice), count: pays })}
        </p>
      </div>
    </div>
  );
}
