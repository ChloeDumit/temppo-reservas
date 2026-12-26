"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { isInstalled, isIos, urlBase64ToUint8Array, type InstallEvent } from "@/lib/device";
import { Icon } from "@/components/app/icon";
import { removeMatchAlertAction, saveMatchAlertAction } from "./actions";

const LEVELS = ["beginner", "intermediate", "advanced"] as const;
const DAYPARTS = ["morning", "afternoon", "evening"] as const;

type Answers = {
  name: string;
  phone: string;
  email: string;
  level: string | null;
  weekdays: number[];
  dayparts: string[];
};
type Saved = Answers & { token: string; via: "push" | "email" };

const EMPTY: Answers = { name: "", phone: "", email: "", level: null, weekdays: [], dayparts: [] };

/**
 * What this browser can do about it:
 * "push" can be told right here; "ios" only after the page is saved to the
 * home screen (Apple's rule); "email" has no push, or has it blocked.
 */
type Reach = "push" | "ios" | "email";

/**
 * "Avisame cuando falte uno": a player says when they can play and is told
 * when a match needs someone. No account; this browser keeps the token, so
 * coming back shows it is on and lets them change or stop it.
 */
export function MatchAlerts({
  slug,
  publicKey,
  weekdays,
  copy,
}: {
  slug: string;
  publicKey: string;
  weekdays: { value: number; label: string }[];
  copy: Record<string, string>;
}) {
  const storageKey = `temppo:match-alert:${slug}`;
  const [reach, setReach] = useState<Reach | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [open, setOpen] = useState(false);
  const [byEmail, setByEmail] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [answers, setAnswers] = useState<Answers>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    let kept: Saved | null = null;
    try {
      kept = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    } catch {
      // Unreadable or blocked storage: start over.
    }
    if (kept?.token) {
      setSaved(kept);
      setAnswers({ ...EMPTY, ...kept });
    }

    const canPush = Boolean(publicKey) && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (canPush && Notification.permission !== "denied") {
      setReach("push");
      // Just saved to an iPhone's home screen: this is what they came for.
      if (isIos() && isInstalled() && !kept?.token) setOpen(true);
    } else if (publicKey && isIos() && !isInstalled()) {
      setReach("ios");
    } else {
      setReach("email");
      setBlocked(canPush);
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [publicKey, storageKey]);

  const set = (change: Partial<Answers>) => setAnswers((now) => ({ ...now, ...change }));
  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const usesEmail = reach === "email" || byEmail;
  const ready =
    answers.name.trim() && answers.phone.replace(/\D/g, "").length >= 6 && (!usesEmail || answers.email.includes("@"));

  /** Asks for permission and signs this device up. Null when they say no. */
  async function subscribe() {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      if (permission === "denied") {
        setBlocked(true);
        setReach("email");
      }
      return null;
    }
    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      }));
    const { keys } = subscription.toJSON();
    return { endpoint: subscription.endpoint, p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" };
  }

  async function save() {
    setPending(true);
    setError(null);
    try {
      const push = usesEmail ? null : await subscribe();
      if (!usesEmail && !push) return;
      const result = await saveMatchAlertAction(slug, {
        ...answers,
        email: usesEmail ? answers.email : null,
        token: saved?.token,
        push,
      });
      if (!result.ok) {
        setError(copy[`error_${result.error}`] ?? copy.error_generic);
        return;
      }
      const next: Saved = { ...answers, token: result.token, via: usesEmail ? "email" : "push" };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Private mode: the notices still work, this browser just won't remember.
      }
      setSaved(next);
      setOpen(false);
    } catch (cause) {
      console.error("[match alerts]", cause);
      setError(copy.error_generic);
    } finally {
      setPending(false);
    }
  }

  async function stop() {
    if (!saved) return;
    setPending(true);
    setError(null);
    try {
      // Only this list. The browser's subscription may also serve a club's
      // own staff on this same device, so it is left alone.
      await removeMatchAlertAction(saved.token);
      localStorage.removeItem(storageKey);
      setSaved(null);
      setOpen(false);
    } catch {
      setError(copy.error_generic);
    } finally {
      setPending(false);
    }
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  }

  // Decided in the browser: what to offer depends on the phone in hand.
  if (!reach) return null;

  const card = "mb-6 rounded-[var(--radius-lg)] bg-surface p-4 shadow-[var(--shadow-soft)]";
  const primary =
    "pressable touch-target w-full rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-50";
  const link = "touch-target w-full text-center text-sm font-medium text-accent underline-offset-4 hover:underline";
  const input = "w-full rounded-[var(--radius-md)] border border-line-strong bg-paper px-3 py-2.5 text-[16px]";

  if (saved && !open) {
    return (
      <section className={card}>
        <div className="flex items-start gap-3">
          <Icon name="check" className="mt-0.5 size-5 shrink-0 text-positive" />
          <div className="min-w-0">
            <h2 className="text-base font-medium text-ink">{copy.savedTitle}</h2>
            <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
              {saved.via === "push" ? copy.savedPush : copy.savedEmail.replace("{email}", saved.email)}
            </p>
          </div>
        </div>
        {error && <p className="mt-2 text-sm text-critical">{error}</p>}
        {installEvent && (
          <button type="button" onClick={install} className={cn(primary, "mt-3")}>
            {copy.install}
          </button>
        )}
        <div className="mt-2 flex flex-wrap gap-x-5">
          <button
            type="button"
            onClick={() => {
              setByEmail(saved.via === "email");
              setOpen(true);
            }}
            className="touch-target text-sm font-medium text-accent"
          >
            {copy.change}
          </button>
          <button type="button" disabled={pending} onClick={stop} className="touch-target text-sm text-ink-soft">
            {copy.stop}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className={card}>
      <h2 className="text-base font-medium text-ink">{copy.title}</h2>
      <p className="mt-0.5 text-sm text-muted">{copy.body}</p>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="pressable touch-target mt-3 w-full rounded-md border border-accent px-4 text-sm font-medium text-accent"
        >
          {copy.open}
        </button>
      ) : reach === "ios" && !byEmail ? (
        <div className="mt-4 border-t border-line pt-4">
          <h3 className="text-sm font-medium text-ink">{copy.iosTitle}</h3>
          <p className="mt-0.5 text-sm text-muted">{copy.iosBody}</p>
          <ol className="mt-3 space-y-3">
            {[copy.iosStep1, copy.iosStep2, copy.iosStep3].map((step, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-medium text-accent">
                  {i + 1}
                </span>
                <span className="pt-0.5 text-sm text-ink">{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted">{copy.inApp}</p>
          <button type="button" onClick={() => setByEmail(true)} className={cn(link, "mt-2")}>
            {copy.byEmail}
          </button>
        </div>
      ) : (
        <form
          noValidate
          className="mt-4 space-y-4 border-t border-line pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !pending) void save();
          }}
        >
          <div className="space-y-3">
            <input
              value={answers.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder={copy.name}
              aria-label={copy.name}
              autoComplete="name"
              className={input}
            />
            <input
              value={answers.phone}
              onChange={(e) => set({ phone: e.target.value })}
              placeholder={copy.phone}
              aria-label={copy.phone}
              inputMode="tel"
              autoComplete="tel"
              className={input}
            />
            {usesEmail && (
              <input
                value={answers.email}
                onChange={(e) => set({ email: e.target.value })}
                placeholder={copy.email}
                aria-label={copy.email}
                type="email"
                autoComplete="email"
                className={input}
              />
            )}
          </div>

          <Choices label={copy.level}>
            {[null, ...LEVELS].map((level) => (
              <Choice key={level ?? "any"} on={answers.level === level} onClick={() => set({ level })}>
                {level ? copy[`level_${level}`] : copy.any}
              </Choice>
            ))}
          </Choices>
          <Choices label={copy.days}>
            {weekdays.map((day) => (
              <Choice
                key={day.value}
                on={answers.weekdays.includes(day.value)}
                onClick={() => set({ weekdays: toggle(answers.weekdays, day.value) })}
              >
                <span className="capitalize">{day.label}</span>
              </Choice>
            ))}
          </Choices>
          <Choices label={copy.times} hint={copy.optional}>
            {DAYPARTS.map((part) => (
              <Choice
                key={part}
                on={answers.dayparts.includes(part)}
                onClick={() => set({ dayparts: toggle(answers.dayparts, part) })}
              >
                {copy[part]}
              </Choice>
            ))}
          </Choices>

          {blocked && (
            <p className="rounded-[var(--radius-md)] bg-caution-soft px-3 py-2 text-sm text-caution">{copy.blocked}</p>
          )}
          {error && <p className="text-sm text-critical">{error}</p>}
          <div>
            <button type="submit" disabled={!ready || pending} className={primary}>
              {pending ? copy.saving : usesEmail ? copy.saveEmail : copy.activate}
            </button>
            <p className="mt-2 text-xs text-muted">{copy.privacy}</p>
            {reach !== "email" && (
              <button type="button" onClick={() => setByEmail(!byEmail)} className={cn(link, "mt-1")}>
                {byEmail ? copy.byPush : copy.byEmail}
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="touch-target w-full text-center text-sm text-ink-soft"
            >
              {copy.close}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function Choices({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </fieldset>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "pressable min-h-10 rounded-[var(--radius-pill)] border px-3.5 text-sm",
        on ? "border-accent bg-accent-soft font-medium text-accent" : "border-line-strong text-ink-soft",
      )}
    >
      {children}
    </button>
  );
}
