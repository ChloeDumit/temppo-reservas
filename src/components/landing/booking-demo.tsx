"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { RUBROS, money, type RubroKey } from "./rubros";

/*
  "Probalo vos": the booking page, in the visitor's hands. It runs entirely
  in the browser (nothing is booked or sent), walks the same steps as a
  real /b/[slug] page, and ends by showing what the business sees.
*/

const SLOTS = ["10:00", "11:30", "13:00", "15:30", "17:00", "18:30"];
/** Pretend some times are taken, differently per day, so it feels real. */
const TAKEN = [[1, 4], [0, 3], [2], [1, 5], [0, 2, 4]];

type Step = "service" | "time" | "details" | "done";

export function BookingDemo() {
  const t = useTranslations("turnos");
  const locale = useLocale() === "en" ? "en" : "es";
  const [key, setKey] = useState<RubroKey>("barberia");
  const [step, setStep] = useState<Step>("service");
  const [service, setService] = useState(0);
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<string | null>(null);
  const [name, setName] = useState("");

  const rubro = RUBROS.find((r) => r.key === key)!;
  const chosen = rubro.services[service];

  const days = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale === "en" ? "en" : "es-UY", { weekday: "short", day: "numeric" });
    const base = new Date();
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i + 1);
      return fmt.format(d);
    });
  }, [locale]);

  function reset(next?: RubroKey) {
    if (next) setKey(next);
    setStep("service");
    setService(0);
    setDay(0);
    setSlot(null);
    setName("");
  }

  return (
    <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-muted">{t("demoPick")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {RUBROS.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => reset(r.key)}
              className={cn(
                "pressable touch-target rounded-full border px-4 text-sm font-semibold",
                r.key === key ? "border-ink bg-ink text-paper" : "border-line-strong bg-surface text-ink sm:hover:border-ink",
              )}
            >
              {r.label[locale]}
            </button>
          ))}
        </div>

        <ol className="mt-8 space-y-4">
          {(["demoStep1", "demoStep2", "demoStep3"] as const).map((k, i) => {
            const active = (i === 0 && step === "service") || (i === 1 && step === "time") || (i === 2 && (step === "details" || step === "done"));
            return (
              <li key={k} className="flex gap-3">
                <span
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold",
                    active ? "bg-accent text-white" : "bg-sunken text-muted",
                  )}
                >
                  {i + 1}
                </span>
                <p className={cn("pt-1 text-[15px] leading-relaxed", active ? "text-ink" : "text-muted")}>{t(k)}</p>
              </li>
            );
          })}
        </ol>

        {step === "done" && (
          <div className="fade-enter mt-8 rounded-[var(--radius-lg)] border border-line bg-surface p-5 shadow-[var(--shadow-soft)]">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">{t("demoYouSee")}</p>
            <div className="mt-3 flex items-stretch gap-3">
              <span className="w-12 shrink-0 pt-1.5 text-sm font-semibold tabular-nums text-muted">{slot}</span>
              <span className="min-w-0 flex-1 rounded-xl border-l-4 border-money bg-money-soft px-3 py-2">
                <span className="block truncate font-semibold">{name.trim() || t("demoGuest")}</span>
                <span className="block truncate text-sm text-ink-soft">
                  {chosen.name} · {days[day]}
                </span>
                {chosen.deposit > 0 && (
                  <span className="mt-0.5 block whitespace-nowrap text-sm font-semibold text-money">
                    {t("depositPaid", { amount: money(chosen.deposit) })}
                  </span>
                )}
              </span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">{t("demoYouSeeBody")}</p>
          </div>
        )}
      </div>

      {/* The booking page on a phone */}
      <div className="mx-auto w-full max-w-[340px]">
        <div className="overflow-hidden rounded-[2.2rem] border-[7px] border-ink bg-paper shadow-[var(--shadow-lift)]">
          <div className="bg-accent px-5 pb-4 pt-5 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">{t("demoBookingAt")}</p>
            <p className="font-display text-xl font-bold leading-tight">{rubro.business}</p>
          </div>

          <div className="min-h-[360px] p-4">
            {step === "service" && (
              <div className="fade-enter space-y-2">
                <p className="text-sm font-semibold">{t("demoChooseService")}</p>
                {rubro.services.map((s, i) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => {
                      setService(i);
                      setStep("time");
                    }}
                    className="pressable flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 text-left sm:hover:border-accent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{s.name}</span>
                      <span className="block text-[13px] text-muted">
                        {s.minutes} min
                        {s.deposit > 0 && <> · {t("demoDeposit", { amount: money(s.deposit) })}</>}
                      </span>
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums">{money(s.price)}</span>
                  </button>
                ))}
              </div>
            )}

            {step === "time" && (
              <div className="fade-enter">
                <button type="button" onClick={() => setStep("service")} className="text-sm font-medium text-accent-hover">
                  ← {chosen.name}
                </button>
                <p className="mt-3 text-sm font-semibold">{t("demoChooseDay")}</p>
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {days.map((d, i) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDay(i);
                        setSlot(null);
                      }}
                      className={cn(
                        "pressable min-h-11 rounded-lg border px-0.5 text-[12px] font-semibold capitalize leading-tight",
                        i === day ? "border-ink bg-ink text-paper" : "border-line bg-surface",
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <p className="mt-4 text-sm font-semibold">{t("demoChooseTime")}</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {SLOTS.map((s, i) => {
                    const taken = TAKEN[day].includes(i);
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={taken}
                        onClick={() => {
                          setSlot(s);
                          setStep("details");
                        }}
                        className={cn(
                          "pressable min-h-11 rounded-lg border text-sm font-semibold tabular-nums",
                          taken ? "border-transparent bg-sunken text-muted line-through" : "border-line bg-surface sm:hover:border-accent",
                        )}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === "details" && (
              <form
                className="fade-enter"
                onSubmit={(e) => {
                  e.preventDefault();
                  setStep("done");
                }}
              >
                <button type="button" onClick={() => setStep("time")} className="text-sm font-medium text-accent-hover">
                  ← {days[day]} · {slot}
                </button>
                <div className="mt-3 rounded-xl bg-sunken p-3 text-sm">
                  <p className="font-semibold">{chosen.name}</p>
                  <p className="text-ink-soft">
                    <span className="capitalize">{days[day]}</span> · {slot} · {chosen.minutes} min
                  </p>
                </div>
                <label className="mt-4 block text-sm font-semibold" htmlFor="demo-name">
                  {t("demoYourName")}
                </label>
                <input
                  id="demo-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("demoNamePlaceholder")}
                  maxLength={30}
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-line-strong bg-surface px-3"
                />
                <button type="submit" className="pressable mt-4 min-h-12 w-full rounded-full bg-accent px-4 font-semibold text-white">
                  {chosen.deposit > 0 ? t("demoPayDeposit", { amount: money(chosen.deposit) }) : t("demoBook")}
                </button>
                <p className="mt-2 text-center text-[12px] text-muted">{t("demoNoAccount")}</p>
              </form>
            )}

            {step === "done" && (
              <div className="fade-enter flex min-h-[320px] flex-col items-center justify-center text-center">
                <span className="flex size-14 items-center justify-center rounded-full bg-money text-2xl text-white">✓</span>
                <p className="mt-4 font-display text-xl font-bold">{t("demoDone")}</p>
                <p className="mt-1 text-sm text-ink-soft">
                  {chosen.name} · <span className="capitalize">{days[day]}</span> · {slot}
                </p>
                <p className="mt-3 text-sm text-ink-soft">{t("demoDoneBody")}</p>
                <button type="button" onClick={() => reset()} className="mt-5 text-sm font-semibold text-accent-hover underline underline-offset-4">
                  {t("demoAgain")}
                </button>
              </div>
            )}
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-muted">{t("demoNote")}</p>
      </div>
    </div>
  );
}
