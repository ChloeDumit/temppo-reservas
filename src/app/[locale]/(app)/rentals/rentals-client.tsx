"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { Sheet } from "@/components/ui/sheet";
import { Icon } from "@/components/app/icon";
import { RentalGrid, type GridBlock, type GridRental, type GridSpace } from "./rental-grid";
import { submitKeeping } from "@/lib/submit-keeping";
import { blockSpaceAction, createRentalAction, type ActionState } from "./actions";

/**
 * The day, and the two things a counter does with it: take a booking and
 * close a court. Both start from the grid — tapping an empty half hour opens
 * the form already filled in with the court and the time, because retyping
 * what you just pointed at is the whole reason paper is still faster.
 */
export function RentalsClient({
  date,
  spaces,
  rentals,
  blocks,
  fromMin,
  toMin,
  currency,
  locale,
  copy,
}: {
  date: string;
  spaces: GridSpace[];
  rentals: GridRental[];
  blocks: GridBlock[];
  fromMin: number;
  toMin: number;
  currency: string;
  locale: string;
  copy: Record<string, string>;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<{ spaceId: string; time: string } | null>(null);
  const [blocking, setBlocking] = useState(false);
  /** The last booking taken, for what a standing one has to report. */
  const [booked, setBooked] = useState<ActionState>(null);

  const [blockState, blockFormAction] = useActionState(blockSpaceAction, null);

  const shortDay = (key: string) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
      new Date(`${key}T12:00:00Z`),
    );

  useEffect(() => {
    if (blockState?.ok) setBlocking(false);
  }, [blockState]);

  const space = spaces.find((s) => s.id === picked?.spaceId);
  const durations = space?.durationsMin?.length ? space.durationsMin : [60, 90];

  return (
    <>
      {booked?.ok && booked.booked !== undefined && (
        <div className="mb-4 rounded-[var(--radius-md)] bg-accent-soft px-4 py-3 text-sm text-ink" role="status">
          <p className="font-medium">{copy.seriesBooked.replace("{count}", String(booked.booked))}</p>
          {booked.skipped && booked.skipped.length > 0 && (
            <p className="mt-1 text-ink-soft">
              {copy.seriesSkipped} {booked.skipped.map(shortDay).join(", ")}
            </p>
          )}
        </div>
      )}

      <div className="mb-4 flex items-center justify-end">
        <Button variant="secondary" size="sm" onClick={() => setBlocking(true)}>
          <Icon name="alert" className="size-4" />
          {copy.blockButton}
        </Button>
      </div>

      <RentalGrid
        spaces={spaces}
        rentals={rentals}
        blocks={blocks}
        fromMin={fromMin}
        toMin={toMin}
        currency={currency}
        locale={locale}
        copy={copy}
        onPick={(spaceId, time) => setPicked({ spaceId, time })}
      />

      <Sheet
        open={Boolean(picked)}
        onClose={() => setPicked(null)}
        title={space ? `${space.name} · ${picked?.time}` : copy.newRental}
      >
        {picked && (
          <BookForm
            key={`${picked.spaceId}-${picked.time}`}
            spaceId={picked.spaceId}
            time={picked.time}
            date={date}
            durations={durations}
            copy={copy}
            onBooked={(result) => {
              setBooked(result);
              setPicked(null);
            }}
          />
        )}
      </Sheet>

      <Sheet open={blocking} onClose={() => setBlocking(false)} title={copy.blockTitle}>
        <form action={blockFormAction} className="space-y-4">
          <input type="hidden" name="date" value={date} />

          <Field label={copy.court}>
            <Select name="spaceId" defaultValue="">
              {/* Empty closes the whole club: rain stops every court at once. */}
              <option value="">{copy.allCourts}</option>
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label={copy.from}>
              <Input name="from" type="time" defaultValue={clock(fromMin)} required />
            </Field>
            <Field label={copy.to}>
              <Input name="to" type="time" defaultValue={clock(toMin)} required />
            </Field>
          </div>

          <Field label={copy.reason}>
            <Input name="reason" placeholder={copy.reasonHint} />
          </Field>

          {blockState?.error && <p className="text-sm text-critical">{copy.generic}</p>}

          <SubmitButton className="w-full">{copy.blockConfirm}</SubmitButton>
        </form>
      </Sheet>
    </>
  );
}

/** For a time input, where the end of the day is written 00:00. */
function clock(min: number) {
  return `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** A booking taken at the counter. Its own component, so each one starts clean. */
function BookForm({
  spaceId,
  time,
  date,
  durations,
  copy,
  onBooked,
}: {
  spaceId: string;
  time: string;
  date: string;
  durations: number[];
  copy: Record<string, string>;
  onBooked: (result: ActionState) => void;
}) {
  const [repeat, setRepeat] = useState(false);
  const [state, action, busy] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await createRentalAction(prev, formData);
    if (result?.ok) onBooked(result);
    return result;
  }, null);

  return (
    <form action={action} onSubmit={submitKeeping(action)} className="space-y-4">
      <input type="hidden" name="spaceId" value={spaceId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="time" value={time} />

      <Field label={copy.duration}>
        <Select name="durationMin" defaultValue={String(durations[0])}>
          {durations.map((d) => (
            <option key={d} value={d}>
              {d} min
            </option>
          ))}
        </Select>
      </Field>

      <Field label={copy.name}>
        <Input name="contactName" required autoComplete="off" />
      </Field>

      <Field label={copy.phone}>
        <Input name="contactPhone" inputMode="tel" autoComplete="off" />
      </Field>

      <Field label={copy.notes}>
        <Textarea name="notes" rows={2} />
      </Field>

      <div className="rounded-[var(--radius-md)] border border-line px-3 py-2.5">
        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          <input
            type="checkbox"
            name="repeat"
            className="size-4"
            checked={repeat}
            onChange={(e) => setRepeat(e.target.checked)}
          />
          {copy.repeat}
        </label>
        <p className="mt-1 pl-6 text-xs text-muted">{copy.repeatHint}</p>
        {repeat && (
          <div className="mt-3 pl-6">
            <Field label={copy.until}>
              <Input name="until" type="date" min={date} />
            </Field>
          </div>
        )}
      </div>

      {state?.error && (
        <p className="text-sm text-critical">
          {state.error === "unavailable"
            ? copy.taken
            : state.error === "closed"
              ? copy.closed
              : state.error === "badDuration"
                ? copy.badDuration
                : copy.generic}
        </p>
      )}

      {/* Offered only once it is known to be closed: nobody needs it before. */}
      {state?.error === "closed" && (
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="force" className="size-4" />
          {copy.force}
        </label>
      )}

      <SubmitButton className="w-full" busy={busy}>
        {copy.confirm}
      </SubmitButton>
    </form>
  );
}
