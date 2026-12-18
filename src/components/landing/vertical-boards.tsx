import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/cn";
import { money } from "./rubros";

/*
  The hero pictures of the clases and canchas landings: a studio's week and a
  club's evening, the way the owner sees them in Temppo. Static examples, with
  one thing happening as you watch (a spot freed to the waitlist, a court
  booked with its seña), the same moves as the turnos day board.
*/

const CLASSES = [
  { day: "Lun", time: "08:00", name: "Pilates reformer", coach: "Caro", booked: 8, cap: 8, waiting: 2 },
  { day: "Lun", time: "09:30", name: "Yoga", coach: "Majo", booked: 9, cap: 12, waiting: 0 },
  { day: "Lun", time: "18:00", name: "Funcional", coach: "Nacho", booked: 11, cap: 14, waiting: 0 },
  { day: "Lun", time: "19:30", name: "Pilates mat", coach: "Caro", booked: 6, cap: 10, waiting: 0 },
];

export async function ClassWeek() {
  const t = await getTranslations("clases");
  return (
    <div className="min-w-0">
      <div className="relative">
        <div className="rounded-[1.75rem] border border-line bg-surface p-4 pb-10 text-ink shadow-[0_24px_60px_rgba(23,48,47,0.12)] sm:p-5 sm:pb-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="min-w-0 truncate font-display text-lg font-bold">Estudio Raíz</p>
            <p className="text-sm font-semibold text-muted">{t("boardToday")}</p>
          </div>
          <ul className="mt-4 space-y-2.5">
            {CLASSES.map((c, i) => {
              const full = c.booked >= c.cap;
              const fresh = i === 0;
              return (
                <li key={c.time} className={cn("rounded-xl px-3 py-2.5", fresh ? "row-pop bg-money-soft ring-1 ring-money/30" : "bg-sunken")}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate text-[14px] font-semibold">
                      <span className="tabular-nums text-muted">{c.time}</span> · {c.name}
                    </p>
                    <p className="shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums">
                      {c.booked}/{c.cap}
                    </p>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className={cn("h-full rounded-full", full ? "bg-accent" : "bg-money")} style={{ width: `${(c.booked / c.cap) * 100}%` }} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[12px] text-ink-soft">
                    {c.coach}
                    {full && <span className="rounded-full bg-accent-soft px-1.5 text-[11px] font-bold text-accent-hover">{t("boardFull")}</span>}
                    {c.waiting > 0 && <span className="text-[11px] font-semibold text-muted">{t("boardWaiting", { count: c.waiting })}</span>}
                  </p>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="text-[12px] text-muted">{t("boardStudents")}</p>
              <p className="font-display text-2xl font-bold tabular-nums">34</p>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-muted">{t("boardFixed")}</p>
              <p className="font-display text-2xl font-bold tabular-nums text-money">21</p>
            </div>
          </div>
        </div>
        <div className="bubble-in relative -mt-6 ml-auto mr-3 flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-2xl bg-cocoa px-3.5 py-2.5 text-paper shadow-[0_12px_30px_rgba(23,48,47,0.3)] sm:-mr-4">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-money text-sm">✓</span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{t("boardFreed")}</span>
            <span className="block truncate text-[12px] text-paper/70">{t("boardFreedWho")}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

const COURTS = ["Cancha 1", "Cancha 2"];
const SLOTS = [
  { time: "18:00", peak: false, price: 1400, taken: ["Leo", "Agus"] },
  { time: "19:30", peak: true, price: 2000, taken: ["Martín", "Sofi"] },
  { time: "21:00", peak: true, price: 2000, taken: ["Pedro", null] },
  { time: "22:30", peak: true, price: 2000, taken: [null, "Fede"] },
];

export async function CourtDay() {
  const t = await getTranslations("canchas");
  const seña = (p: number) => Math.round((p * 0.25) / 50) * 50;
  return (
    <div className="min-w-0">
      <div className="relative">
        <div className="rounded-[1.75rem] border border-line bg-surface p-4 pb-10 text-ink shadow-[0_24px_60px_rgba(23,48,47,0.12)] sm:p-5 sm:pb-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="min-w-0 truncate font-display text-lg font-bold">Punta Pádel</p>
            <p className="text-sm font-semibold text-muted">{t("boardToday")}</p>
          </div>
          <div className="mt-4 grid grid-cols-[3rem_1fr_1fr] gap-2 text-[12px] font-semibold text-ink-soft">
            <span />
            {COURTS.map((c) => (
              <span key={c} className="truncate">{c}</span>
            ))}
          </div>
          <div className="mt-2 space-y-2">
            {SLOTS.map((s, row) => (
              <div key={s.time} className="grid grid-cols-[3rem_1fr_1fr] items-stretch gap-2">
                <div className="pt-2 text-[12px] font-semibold tabular-nums text-muted">
                  {s.time}
                  {s.peak && <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-accent-hover">{t("boardPeak")}</span>}
                </div>
                {s.taken.map((who, col) => {
                  const fresh = row === 2 && col === 1;
                  if (!who && !fresh) {
                    return (
                      <div key={col} className="min-w-0 rounded-xl border border-dashed border-line-strong px-2.5 py-2">
                        <p className="text-[12px] font-semibold text-muted">{t("boardFree")}</p>
                        <p className="whitespace-nowrap text-[12px] tabular-nums text-ink-soft">{money(s.price)}</p>
                      </div>
                    );
                  }
                  return (
                    <div key={col} className={cn("relative min-w-0 rounded-xl px-2.5 py-2", fresh ? "row-pop bg-money-soft ring-1 ring-money/30" : "bg-sunken")}>
                      {fresh && (
                        <span className="absolute -top-2 right-2 rounded-full bg-money px-1.5 text-[10px] font-bold uppercase text-white">{t("new")}</span>
                      )}
                      <p className="truncate text-[13px] font-semibold">{fresh ? "Nico" : who}</p>
                      <p className="whitespace-nowrap text-[11px] font-semibold text-money">✓ {t("boardDeposit", { amount: money(seña(s.price)) })}</p>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="text-[12px] text-muted">{t("boardHours")}</p>
              <p className="font-display text-2xl font-bold tabular-nums">7 / 8</p>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] text-muted">{t("boardDeposits")}</p>
              <p className="whitespace-nowrap font-display text-2xl font-bold tabular-nums text-money">{money(2 * seña(1400) + 5 * seña(2000))}</p>
            </div>
          </div>
        </div>
        <div className="bubble-in relative -mt-6 ml-auto mr-3 flex w-fit max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-2xl bg-cocoa px-3.5 py-2.5 text-paper shadow-[0_12px_30px_rgba(23,48,47,0.3)] sm:-mr-4">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-money text-sm">$</span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{t("boardPaid", { amount: money(seña(2000)) })}</span>
            <span className="block truncate text-[12px] text-paper/70">Nico · Cancha 2 · 21:00 · Mercado Pago</span>
          </span>
        </div>
      </div>
    </div>
  );
}
