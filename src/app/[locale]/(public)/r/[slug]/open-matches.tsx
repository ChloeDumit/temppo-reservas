"use client";

import { useEffect, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { Icon } from "@/components/app/icon";
import { joinMatchAction } from "./actions";

export type PublicMatch = {
  id: string;
  /** Formatted on the server, in the club's zone. */
  when: string;
  spaceName: string;
  level: string | null;
  organizer: string;
  /** First names of everyone in, organizer first. */
  players: string[];
  spotsLeft: number;
  playersTotal: number;
  shareCents: number;
};

/**
 * The matches with a place free, and the one thing to do with each: take it.
 * A name and a phone, nothing else; the place is held on the spot and the
 * player gets a link to see the match and drop out.
 */
export function OpenMatches({
  slug,
  matches,
  highlight,
  currency,
  locale,
  copy,
}: {
  slug: string;
  matches: PublicMatch[];
  highlight?: string | null;
  currency: string;
  locale: string;
  copy: Record<string, string>;
}) {
  const [joining, setJoining] = useState<string | null>(highlight ?? null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<{ id: string; manageUrl: string; name: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // A shared link lands on its match, not at the top of a list.
  useEffect(() => {
    if (highlight) document.getElementById(`partido-${highlight}`)?.scrollIntoView({ block: "center" });
  }, [highlight]);

  const money = (cents: number) => formatMoney(cents, currency, locale);
  const fill = (text: string, values: Record<string, string | number>) =>
    Object.entries(values).reduce((out, [k, v]) => out.replaceAll(`{${k}}`, String(v)), text);

  if (matches.length === 0) return null;

  return (
    <section className="mb-6">
      <h2 className="text-lg text-ink">{copy.title}</h2>
      <p className="mt-0.5 text-sm text-muted">{copy.subtitle}</p>

      <ul className="mt-3 space-y-3">
        {matches.map((match) => {
          const open = joining === match.id;
          const done = joined?.id === match.id;
          // Their own place shows at once, without waiting for a reload.
          const m = done
            ? { ...match, spotsLeft: match.spotsLeft - 1, players: [...match.players, joined.name] }
            : match;
          // Whoever the organizer brings: they take places but left no name.
          const guests = Math.max(0, m.playersTotal - m.spotsLeft - m.players.length);
          const circles = [m.players[0]?.slice(0, 1), ...Array<string>(guests).fill("+1"), ...m.players.slice(1).map((p) => p.slice(0, 1))];
          return (
            <li
              key={m.id}
              id={`partido-${m.id}`}
              className={cn(
                "rounded-[var(--radius-lg)] bg-surface p-4 shadow-[var(--shadow-soft)]",
                highlight === m.id && "ring-2 ring-accent",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-ink first-letter:uppercase">{m.when}</p>
                  <p className="mt-0.5 truncate text-sm text-ink-soft">
                    {m.spaceName}
                    {m.level ? ` · ${m.level}` : ""}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[var(--radius-pill)] bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
                  {m.spotsLeft === 0
                    ? copy.full
                    : m.spotsLeft === 1
                      ? copy.oneLeft
                      : fill(copy.manyLeft, { count: m.spotsLeft })}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="flex -space-x-1.5">
                  {circles.slice(0, 6).map((label, i) => (
                    <span
                      key={i}
                      className="flex size-7 items-center justify-center rounded-full border-2 border-surface bg-accent text-[11px] font-medium uppercase text-white"
                    >
                      {label}
                    </span>
                  ))}
                  {Array.from({ length: Math.min(m.spotsLeft, 4) }).map((_, i) => (
                    <span
                      key={`free-${i}`}
                      className="size-7 rounded-full border-2 border-dashed border-line-strong bg-surface"
                      aria-hidden
                    />
                  ))}
                </div>
                <p className="min-w-0 truncate text-xs text-muted">
                  {fill(copy.organizedBy, { name: m.organizer })}
                </p>
              </div>

              <p className="mt-2 text-xs text-muted">
                {fill(copy.share, { amount: money(m.shareCents), total: m.playersTotal })}
              </p>

              {done ? (
                <div className="mt-3 rounded-[var(--radius-md)] bg-positive-soft px-3 py-3 text-sm text-positive">
                  <p className="font-medium">{copy.joinedTitle}</p>
                  <a href={joined.manageUrl} className="mt-1 inline-block font-medium underline underline-offset-4">
                    {copy.joinedLink}
                  </a>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(`${fill(copy.joinedSaved, { when: m.when })} ${typeof window === "undefined" ? joined.manageUrl : new URL(joined.manageUrl, window.location.href).href}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 flex items-center gap-1.5 text-ink-soft underline-offset-4 hover:underline"
                  >
                    <Icon name="share" className="size-4" />
                    {copy.saveLink}
                  </a>
                </div>
              ) : open ? (
                <div className="mt-3 space-y-3 border-t border-line pt-3">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={copy.name}
                    aria-label={copy.name}
                    autoComplete="name"
                    className="w-full rounded-[var(--radius-md)] border border-line-strong bg-paper px-3 py-2.5 text-[16px]"
                  />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={copy.phone}
                    aria-label={copy.phone}
                    inputMode="tel"
                    autoComplete="tel"
                    className="w-full rounded-[var(--radius-md)] border border-line-strong bg-paper px-3 py-2.5 text-[16px]"
                  />
                  <p className="text-xs text-muted">{copy.phoneShared}</p>
                  {error && <p className="text-sm text-critical">{error}</p>}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setJoining(null)}
                      className="pressable touch-target rounded-md border border-line-strong px-4 text-sm text-ink-soft"
                    >
                      {copy.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={pending || !name.trim() || phone.replace(/\D/g, "").length < 6}
                      onClick={() =>
                        startTransition(async () => {
                          setError(null);
                          const result = await joinMatchAction({ slug, rentalId: m.id, name, phone });
                          if (result.ok) setJoined({ id: m.id, manageUrl: result.manageUrl, name: name.trim().split(/\s+/)[0] });
                          else setError(copy[`error_${result.error}`] ?? copy.error_generic);
                        })
                      }
                      className="pressable touch-target flex-1 rounded-md bg-accent px-4 text-sm font-medium text-white disabled:opacity-50"
                    >
                      {pending ? copy.joining : copy.confirmJoin}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setJoining(m.id);
                  }}
                  className="pressable touch-target mt-3 w-full rounded-md border border-accent px-4 text-sm font-medium text-accent"
                >
                  {copy.join}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
