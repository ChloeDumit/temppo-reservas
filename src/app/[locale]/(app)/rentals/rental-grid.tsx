"use client";

import { useActionState, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { Icon } from "@/components/app/icon";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { submitKeeping } from "@/lib/submit-keeping";
import {
  acceptWithoutDepositAction,
  cancelRentalAction,
  chargeRentalAction,
  endSeriesAction,
  markNoShowAction,
  removeBlockAction,
  undoChargeAction,
  undoNoShowAction,
} from "./actions";

export type GridSpace = {
  id: string;
  name: string;
  kind: string | null;
  openMin: number | null;
  closeMin: number | null;
  /** The lengths this court is let for, offered on the counter's form. */
  durationsMin: number[];
};

export type GridRental = {
  id: string;
  spaceId: string;
  contactName: string;
  contactPhone: string | null;
  /** Minutes since local midnight, resolved on the server. */
  fromMin: number;
  toMin: number;
  label: string;
  priceCents: number;
  /** Still to collect at the club. */
  balanceCents: number;
  charges: { id: string; label: string }[];
  status: string;
  source: string;
  notes: string | null;
  /** One week of a standing booking. */
  series: boolean;
  /** "Seña pagada", "Seña pendiente", or nothing when none was asked. */
  depositLabel: string | null;
  /** wa.me with the reminder already written, when there is a phone. */
  reminderLink: string | null;
  /** An open match: "3/4" and who joined, with a WhatsApp link each. */
  match: { label: string; players: { name: string; phone: string; link: string | null }[] } | null;
};

export type GridBlock = {
  id: string;
  spaceId: string | null;
  fromMin: number;
  toMin: number;
  reason: string | null;
};

/** One hour of grid, in pixels. Tall enough that a 30-minute slot is tappable. */
const HOUR = 64;

export function RentalGrid({
  spaces,
  rentals,
  blocks,
  fromMin,
  toMin,
  currency,
  locale,
  copy,
  onPick,
}: {
  spaces: GridSpace[];
  rentals: GridRental[];
  blocks: GridBlock[];
  fromMin: number;
  toMin: number;
  currency: string;
  locale: string;
  copy: Record<string, string>;
  /** Tapping empty space opens the counter's booking form, pre-filled. */
  onPick: (spaceId: string, hhmm: string) => void;
}) {
  // By id, so the sheet shows what the day says now, not when it was opened.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rentals.find((r) => r.id === openId) ?? null;
  const setOpen = (rental: GridRental | null) => setOpenId(rental?.id ?? null);
  const [closed, setClosed] = useState<{ block: GridBlock; spaceId: string; at: number } | null>(null);

  const money = (cents: number) => formatMoney(cents, currency, locale);
  const top = (min: number) => ((min - fromMin) / 60) * HOUR;
  const height = (from: number, to: number) => Math.max(((to - from) / 60) * HOUR, 22);

  const hours: number[] = [];
  for (let m = Math.floor(fromMin / 60) * 60; m <= toMin; m += 60) hours.push(m);

  const gridHeight = ((toMin - fromMin) / 60) * HOUR;

  return (
    <>
      {/*
        Courts across, hours down — the shape every club already reads, and
        the only one where "is anything free at eight" is a glance rather than
        a scroll through a list. The whole grid scrolls sideways on a phone,
        with the hour rail pinned so a column is never orphaned from its time.
      */}
      <div className="overflow-x-auto">
        <div className="flex min-w-max">
          <div className="sticky left-0 z-10 w-12 shrink-0 bg-paper">
            <div className="h-9" />
            <div className="relative" style={{ height: gridHeight }}>
              {hours.map((m) => (
                <span
                  key={m}
                  className="absolute -translate-y-1/2 pr-2 text-right text-[11px] tabular-nums text-muted"
                  style={{ top: top(m), width: "100%" }}
                >
                  {String(Math.floor(m / 60) % 24).padStart(2, "0")}
                </span>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            {spaces.map((space) => {
              const mine = rentals.filter((r) => r.spaceId === space.id);
              const myBlocks = blocks.filter((b) => b.spaceId === null || b.spaceId === space.id);

              return (
                <div key={space.id} className="w-[132px] shrink-0 sm:w-[160px]">
                  <p className="flex h-9 items-center justify-center truncate rounded-t-[var(--radius-md)] bg-sunken px-2 text-xs font-medium text-ink">
                    {space.name}
                  </p>

                  <div
                    className="relative rounded-b-[var(--radius-md)] border border-line bg-surface"
                    style={{ height: gridHeight }}
                  >
                    {/* Hour lines, and the hours this court is shut. */}
                    {hours.map((m) => (
                      <span
                        key={m}
                        className="absolute inset-x-0 border-t border-line/70"
                        style={{ top: top(m) }}
                        aria-hidden
                      />
                    ))}

                    {space.openMin !== null && space.openMin > fromMin && (
                      <span
                        className="absolute inset-x-0 bg-sunken/70"
                        style={{ top: 0, height: top(space.openMin) }}
                        aria-hidden
                      />
                    )}
                    {space.closeMin !== null && space.closeMin < toMin && (
                      <span
                        className="absolute inset-x-0 bg-sunken/70"
                        style={{ top: top(space.closeMin), bottom: 0 }}
                        aria-hidden
                      />
                    )}

                    {/* Tap anywhere open to start a booking at that half hour. */}
                    {hours.flatMap((m) =>
                      [0, 30].map((half) => {
                        const at = m + half;
                        if (at < (space.openMin ?? fromMin) || at >= (space.closeMin ?? toMin)) return null;
                        return (
                          <button
                            key={`${m}-${half}`}
                            type="button"
                            onClick={() =>
                              onPick(
                                space.id,
                                `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`,
                              )
                            }
                            aria-label={copy.bookAt}
                            className="absolute inset-x-0 hover:bg-accent-soft/60"
                            style={{ top: top(at), height: HOUR / 2 }}
                          />
                        );
                      }),
                    )}

                    {myBlocks.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        title={b.reason ?? copy.blocked}
                        onClick={(e) => {
                          // The half hour they touched, for booking over it.
                          const into = Math.floor(e.nativeEvent.offsetY / (HOUR / 2)) * 30;
                          const start = Math.ceil(b.fromMin / 30) * 30;
                          setClosed({ block: b, spaceId: space.id, at: start + Math.max(0, into) });
                        }}
                        className="absolute inset-x-1 flex items-start text-left rounded-[6px] bg-[repeating-linear-gradient(45deg,var(--color-sunken)_0_6px,var(--color-line)_6px_12px)] px-1.5 py-1 text-[10px] text-muted"
                        style={{ top: top(b.fromMin), height: height(b.fromMin, b.toMin) }}
                      >
                        {b.reason ?? copy.blocked}
                      </button>
                    ))}

                    {mine.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setOpen(r)}
                        className={cn(
                          "absolute inset-x-1 overflow-hidden rounded-[6px] px-1.5 py-1 text-left",
                          r.status === "NO_SHOW"
                            ? "bg-critical-soft text-critical"
                            : r.status === "PENDING_PAYMENT"
                              ? "bg-caution-soft text-caution"
                              : "bg-accent text-white",
                        )}
                        style={{ top: top(r.fromMin), height: height(r.fromMin, r.toMin) }}
                      >
                        <span className="flex items-center gap-1 text-[11px] font-medium leading-tight">
                          {r.series && <Icon name="repeat" className="size-3 shrink-0" />}
                          <span className="truncate">{r.contactName}</span>
                          {r.status === "CONFIRMED" && r.balanceCents === 0 && (
                            <Icon name="check" className="ml-auto size-3 shrink-0" aria-label={copy.fullyPaid} />
                          )}
                          {r.match && (
                            <span className="ml-auto shrink-0 rounded-full bg-white/25 px-1 text-[10px] tabular-nums">{r.match.label}</span>
                          )}
                        </span>
                        <span className="block truncate text-[10px] leading-tight opacity-80">
                          {r.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open?.contactName ?? ""}>
        {open && (
          <div className="space-y-4">
            <div className="space-y-1 text-sm text-ink-soft">
              <p className="text-base font-medium text-ink">
                {spaces.find((s) => s.id === open.spaceId)?.name} · {open.label}
              </p>
              <p className="whitespace-nowrap">
                {money(open.priceCents)}
                {open.depositLabel && <span className="text-muted"> · {open.depositLabel}</span>}
              </p>
              {open.match && (
                <div className="rounded-[var(--radius-md)] bg-sunken px-3 py-2">
                  <p className="text-xs font-medium uppercase tracking-widest text-muted">
                    {copy.openMatch} · {open.match.label}
                  </p>
                  {open.match.players.length > 0 ? (
                    <ul className="mt-1 space-y-0.5">
                      {open.match.players.map((p, i) => (
                        <li key={i} className="flex items-center justify-between gap-2">
                          <span className="truncate text-ink">{p.name}</span>
                          {p.link ? (
                            <a href={p.link} target="_blank" rel="noreferrer" className="shrink-0 text-accent">
                              {p.phone}
                            </a>
                          ) : (
                            <span className="shrink-0">{p.phone}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-muted">{copy.openMatchEmpty}</p>
                  )}
                </div>
              )}
              {open.series && (
                <p className="flex items-center gap-1.5 text-accent">
                  <Icon name="repeat" className="size-4" />
                  {copy.standing}
                </p>
              )}
              {open.contactPhone && (
                <p>
                  <a href={`tel:${open.contactPhone}`} className="text-accent">
                    {open.contactPhone}
                  </a>
                </p>
              )}
              {open.notes && <p className="text-muted">{open.notes}</p>}
              <p className="text-xs uppercase tracking-widest text-muted">
                {open.source === "ONLINE" ? copy.sourceOnline : copy.sourceCounter}
              </p>
            </div>

            {(open.status === "CONFIRMED" || open.charges.length > 0) && (
              <Balance key={`${open.id}-${open.balanceCents}`} rental={open} money={money} copy={copy} />
            )}

            {open.reminderLink && open.status !== "NO_SHOW" && (
              <a
                href={open.reminderLink}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-10 items-center justify-center gap-2 rounded-full border border-line px-4 text-sm font-medium text-ink hover:bg-sunken"
              >
                <Icon name="whatsapp" className="size-4" />
                {copy.remindWa}
              </a>
            )}

            {open.status === "CONFIRMED" && (
              <div className="flex flex-wrap gap-2">
                <form action={markNoShowAction} onSubmit={() => setOpen(null)}>
                  <input type="hidden" name="id" value={open.id} />
                  <Button type="submit" variant="secondary" size="sm">
                    {copy.noShow}
                  </Button>
                </form>
                <form action={cancelRentalAction} onSubmit={() => setOpen(null)}>
                  <input type="hidden" name="id" value={open.id} />
                  <Button type="submit" variant="danger" size="sm">
                    <Icon name="x" className="size-4" />
                    {copy.cancel}
                  </Button>
                </form>
                {open.series && (
                  <form action={endSeriesAction} onSubmit={() => setOpen(null)}>
                    <input type="hidden" name="id" value={open.id} />
                    <Button type="submit" variant="ghost" size="sm">
                      {copy.endSeries}
                    </Button>
                  </form>
                )}
              </div>
            )}

            {open.status === "PENDING_PAYMENT" && (
              <AwaitingDeposit key={open.id} id={open.id} copy={copy} onAccepted={() => setOpen(null)} />
            )}
            {open.status === "NO_SHOW" && (
              <NoShow key={open.id} id={open.id} copy={copy} onUndone={() => setOpen(null)} />
            )}
          </div>
        )}
      </Sheet>

      <Sheet
        open={Boolean(closed)}
        onClose={() => setClosed(null)}
        title={closed ? (closed.block.reason ?? copy.blocked) : ""}
      >
        {closed && (
          <div className="space-y-3">
            <p className="text-base font-medium text-ink">
              {closed.block.spaceId ? spaces.find((s) => s.id === closed.spaceId)?.name : copy.allCourts} ·{" "}
              {clockLabel(closed.block.fromMin)}–{clockLabel(closed.block.toMin)}
            </p>
            {!closed.block.spaceId && spaces.length > 1 && <p className="text-sm text-muted">{copy.reopenAll}</p>}
            <form action={removeBlockAction} onSubmit={() => setClosed(null)}>
              <input type="hidden" name="id" value={closed.block.id} />
              <Button type="submit" className="w-full">
                {copy.reopen}
              </Button>
            </form>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                const { spaceId, at } = closed;
                setClosed(null);
                onPick(spaceId, clockLabel(at));
              }}
            >
              {copy.bookAnyway}
            </Button>
          </div>
        )}
      </Sheet>
    </>
  );
}

/** "20:30" from minutes since midnight; the end of the day reads 00:00. */
function clockLabel(min: number) {
  return `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** What was collected at the club, and what is left to. */
function Balance({ rental, money, copy }: { rental: GridRental; money: (cents: number) => string; copy: Record<string, string> }) {
  const [state, action, busy] = useActionState(chargeRentalAction, null);

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] border border-line p-3">
      <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
        {rental.balanceCents === 0 && <Icon name="check" className="size-4 text-positive" />}
        {rental.balanceCents === 0 ? copy.fullyPaid : copy.remaining.replace("{amount}", money(rental.balanceCents))}
      </p>

      {rental.charges.length > 0 && (
        <ul>
          {rental.charges.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 text-sm text-ink-soft">
              <span className="whitespace-nowrap">{c.label}</span>
              <form action={undoChargeAction}>
                <input type="hidden" name="id" value={rental.id} />
                <input type="hidden" name="chargeId" value={c.id} />
                <Button type="submit" variant="ghost" size="sm" aria-label={copy.undoCharge} title={copy.undoCharge}>
                  <Icon name="x" className="size-3.5" />
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {rental.status === "CONFIRMED" && rental.balanceCents > 0 && (
        <form action={action} onSubmit={submitKeeping(action)} className="space-y-3">
          <input type="hidden" name="id" value={rental.id} />
          <div className="grid grid-cols-2 gap-2">
            <Field label={copy.chargeAmount} htmlFor="charge-amount">
              <Input
                id="charge-amount"
                name="amount"
                inputMode="decimal"
                required
                defaultValue={String(rental.balanceCents / 100).replace(".", ",")}
              />
            </Field>
            <Field label={copy.chargeMethod} htmlFor="charge-method">
              <Select id="charge-method" name="method" defaultValue="CASH">
                {["CASH", "BANK_TRANSFER", "MERCADO_PAGO", "OTHER"].map((m) => (
                  <option key={m} value={m}>
                    {copy[`method${m}`]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {state?.error && (
            <p role="alert" className="text-sm text-critical">
              {state.error === "tooMuch" ? copy.chargeTooMuch : state.error === "amount" ? copy.chargeBad : copy.generic}
            </p>
          )}
          <SubmitButton size="sm" className="w-full" busy={busy}>
            {copy.charge}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

/** Marked as a no-show, with the way back for a slip or a late arrival. */
function NoShow({ id, copy, onUndone }: { id: string; copy: Record<string, string>; onUndone: () => void }) {
  const [pending, start] = useTransition();
  const [taken, setTaken] = useState(false);

  const undo = () =>
    start(async () => {
      const result = await undoNoShowAction(id);
      if (result?.ok) onUndone();
      else setTaken(true);
    });

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] bg-sunken p-3">
      <p className="text-sm text-muted">{copy.wasNoShow}</p>
      <Button type="button" variant="secondary" size="sm" className="w-full" disabled={pending} onClick={undo}>
        {copy.undoNoShow}
      </Button>
      {taken && (
        <p role="alert" className="text-sm text-critical">
          {copy.undoTaken}
        </p>
      )}
    </div>
  );
}

/** A held court: wait for the seña, or take the booking without it. */
function AwaitingDeposit({ id, copy, onAccepted }: { id: string; copy: Record<string, string>; onAccepted: () => void }) {
  const [pending, start] = useTransition();
  const [taken, setTaken] = useState(false);

  const accept = () =>
    start(async () => {
      const result = await acceptWithoutDepositAction(id);
      if (result?.ok) onAccepted();
      else setTaken(true);
    });

  return (
    <div className="space-y-3 rounded-[var(--radius-md)] bg-caution-soft p-3">
      <p className="text-sm text-caution">{copy.awaitingPayment}</p>
      <Button type="button" size="sm" className="w-full" disabled={pending} onClick={accept}>
        {copy.acceptWithoutDeposit}
      </Button>
      <p className="text-xs text-ink-soft">{copy.acceptWithoutDepositHint}</p>
      {taken && (
        <p role="alert" className="text-sm text-critical">
          {copy.taken}
        </p>
      )}
    </div>
  );
}
