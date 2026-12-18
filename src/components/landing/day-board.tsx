"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { RUBROS, money, type RubroKey } from "./rubros";

/**
 * The hero's product shot: a business's day in Temppo, one column per
 * professional, every turno with its seña, and what came in today. It sells
 * the team and the money (where Temppo is strongest) rather than a single
 * notification. The rubro chips swap the example business.
 */
export function DayBoard() {
  const t = useTranslations("turnos");
  const locale = useLocale() === "en" ? "en" : "es";
  const [key, setKey] = useState<RubroKey>("barberia");
  const rubro = RUBROS.find((r) => r.key === key)!;

  const all = [...rubro.today, { ...rubro.incoming, staff: rubro.today[1].staff, fresh: true }];
  const staff = [...new Set(all.map((a) => a.staff))];
  const deposits = all.reduce((sum, a) => sum + rubro.services[a.service].deposit, 0);
  const fresh = rubro.services[rubro.incoming.service];

  return (
    <div className="min-w-0">
      <div className="-mx-5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:overflow-visible md:px-0">
        <div role="tablist" aria-label={t("rubroPick")} className="flex w-max gap-2 md:w-auto md:flex-wrap">
          {RUBROS.map((r) => (
            <button
              key={r.key}
              type="button"
              role="tab"
              aria-selected={r.key === key}
              onClick={() => setKey(r.key)}
              className={cn(
                "pressable touch-target whitespace-nowrap rounded-full border px-4 text-sm font-semibold",
                r.key === key ? "border-rose bg-rose text-cocoa" : "border-paper/25 text-paper/80 sm:hover:border-paper",
              )}
            >
              {r.label[locale]}
            </button>
          ))}
        </div>
      </div>

      <div key={key} className="relative mt-6">
        <div className="fade-enter rounded-[1.75rem] border border-line bg-surface p-4 pb-10 text-ink shadow-[0_24px_60px_rgba(20,6,11,0.35)] sm:p-5 sm:pb-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="min-w-0 truncate font-display text-lg font-bold">{rubro.business}</p>
            <p className="text-sm font-semibold text-muted">{t("boardToday")}</p>
          </div>

          <div className={cn("mt-4 grid gap-3", staff.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
            {staff.map((name, i) => (
              <div key={name} className="min-w-0">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-soft">
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                      i === 0 ? "bg-accent-soft text-accent-hover" : "bg-sun/50 text-ink",
                    )}
                  >
                    {name.replace(/^Dra?\.\s*/, "").charAt(0)}
                  </span>
                  <span className="truncate">{name}</span>
                </p>
                <ul className="mt-2 space-y-2">
                  {all
                    .filter((a) => a.staff === name)
                    .map((a) => {
                      const s = rubro.services[a.service];
                      const isFresh = "fresh" in a;
                      return (
                        <li
                          key={a.time}
                          className={cn(
                            "rounded-xl px-2.5 py-2",
                            isFresh ? "row-pop bg-money-soft ring-1 ring-money/30" : "bg-sunken",
                          )}
                        >
                          <p className="flex items-baseline justify-between gap-2 text-[12px] font-semibold tabular-nums text-muted">
                            {a.time}
                            {isFresh && <span className="rounded-full bg-money px-1.5 text-[10px] font-bold uppercase text-white">{t("new")}</span>}
                          </p>
                          <p className="truncate text-[13px] font-semibold text-ink">{a.client}</p>
                          <p className="truncate text-[12px] text-ink-soft">{s.name}</p>
                          {s.deposit > 0 && (
                            <p className="mt-0.5 whitespace-nowrap text-[11px] font-semibold text-money">✓ {t("boardDeposit", { amount: money(s.deposit) })}</p>
                          )}
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="text-[12px] text-muted">{t("boardCount")}</p>
              <p className="font-display text-2xl font-bold tabular-nums">{all.length}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-muted">{t("boardDeposits")}</p>
              <p className="whitespace-nowrap font-display text-2xl font-bold tabular-nums text-money">{money(deposits)}</p>
            </div>
          </div>
        </div>

        {/* The payment that just landed */}
        {fresh.deposit > 0 && (
          <div className="pay-chip bubble-in relative -mt-6 ml-auto mr-3 flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-2xl bg-cocoa px-3.5 py-2.5 text-paper shadow-[0_12px_30px_rgba(36,52,71,0.3)] sm:-mr-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-money text-sm">$</span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold">{t("boardPaid", { amount: money(fresh.deposit) })}</span>
              <span className="block truncate text-[12px] text-paper/70">
                {rubro.incoming.client} · {rubro.incoming.time} · Mercado Pago
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
