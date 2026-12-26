"use client";

import { useState } from "react";
import { Field, Input } from "@/components/ui/field";
import { Icon } from "@/components/app/icon";

/** Days that share the same hours. */
export type HoursGroup = { weekdays: number[]; from: string; to: string };

/** Monday first, matching every other day picker in the app. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/**
 * When a court opens. One span for the whole week is the common case and
 * stays one row; a day that keeps other hours goes in a group of its own.
 * A day belongs to a single group, so ticking it in one takes it out of the
 * other. The form gets one `hours` field per open day: "0|09:00|20:00".
 */
export function OpeningHours({
  initial,
  weekdayLabels,
  copy,
}: {
  initial: HoursGroup[];
  weekdayLabels: string[];
  copy: Record<string, string>;
}) {
  const [groups, setGroups] = useState(initial);

  const toggle = (index: number, day: number) =>
    setGroups((now) =>
      now.map((g, i) => {
        const without = g.weekdays.filter((d) => d !== day);
        return { ...g, weekdays: i === index && !g.weekdays.includes(day) ? [...without, day] : without };
      }),
    );
  const setTime = (index: number, field: "from" | "to", value: string) =>
    setGroups((now) => now.map((g, i) => (i === index ? { ...g, [field]: value } : g)));

  return (
    <div className="space-y-3">
      {groups.map((group, index) => (
        <div
          key={index}
          role="group"
          aria-label={copy.days}
          className={groups.length > 1 ? "space-y-3 rounded-[var(--radius-md)] bg-sunken p-3" : "space-y-3"}
        >
          {group.weekdays.map((day) => (
            <input key={day} type="hidden" name="hours" value={`${day}|${group.from}|${group.to}`} />
          ))}
          <div className="flex min-h-8 items-center justify-between gap-2">
            <p className="text-sm font-medium text-ink-soft">{copy.days}</p>
            {index > 0 && (
              <button
                type="button"
                onClick={() => setGroups((now) => now.filter((_, i) => i !== index))}
                aria-label={copy.removeHours}
                title={copy.removeHours}
                className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink"
              >
                <Icon name="x" className="size-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEEK.map((day) => {
              const on = group.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(index, day)}
                  className={`rounded-[var(--radius-pill)] border px-3 py-1.5 text-sm ${
                    on ? "border-accent bg-accent text-white" : "border-line-strong bg-surface text-ink-soft"
                  }`}
                >
                  {weekdayLabels[day]}
                </button>
              );
            })}
          </div>
          <div className="grid gap-3 min-[360px]:grid-cols-2">
            <Field label={copy.opensAt}>
              <Input type="time" value={group.from} onChange={(e) => setTime(index, "from", e.target.value)} required />
            </Field>
            <Field label={copy.closesAt}>
              <Input type="time" value={group.to} onChange={(e) => setTime(index, "to", e.target.value)} required />
            </Field>
          </div>
        </div>
      ))}

      {groups.length < WEEK.length && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setGroups((now) => [...now, { weekdays: [], from: now[0].from, to: now[0].to }])}
            className="min-h-10 text-sm font-medium text-accent"
          >
            + {copy.addHours}
          </button>
          {groups.length === 1 && <p className="text-xs text-muted">{copy.addHoursHint}</p>}
        </div>
      )}
    </div>
  );
}
