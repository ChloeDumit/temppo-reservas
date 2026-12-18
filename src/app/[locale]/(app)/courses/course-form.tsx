"use client";

import { useActionState, useEffect, useState } from "react";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { useSheetClose } from "@/components/app/sheet-form";
import { Icon } from "@/components/app/icon";
import { saveCourseAction, type CourseState } from "./actions";

export type CourseValues = {
  id?: string;
  name: string;
  description: string;
  staffId: string;
  locationId: string;
  capacity: string;
  price: string;
  deposit: string;
  sessions: { date: string; start: string; end: string }[];
};

/**
 * «Nuevo curso» and its edit. Sessions are rows she adds one by one: a
 * course is a handful of fixed dates, not a weekly rule.
 */
export function CourseForm({
  values,
  staff,
  locations,
  currency,
  today,
  locked,
}: {
  values: CourseValues;
  staff: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  currency: string;
  today: string;
  /** Someone already signed up: the dates and who gives it stay as they are. */
  locked: boolean;
}) {
  const [state, submit] = useActionState<CourseState, FormData>(saveCourseAction, null);
  const close = useSheetClose();
  const [rows, setRows] = useState(values.sessions.length ? values.sessions : [{ date: "", start: "", end: "" }]);

  // Saved: the sheet closes. A new course goes to its own page from the server.
  useEffect(() => {
    if (state?.ok) close();
  }, [state, close]);

  const setRow = (i: number, key: "date" | "start" | "end", value: string) =>
    setRows((r) => r.map((row, j) => (j === i ? { ...row, [key]: value } : row)));

  // The next session usually falls a week after the last, at the same time.
  const addRow = () =>
    setRows((r) => {
      const last = r[r.length - 1];
      if (!last?.date) return [...r, { date: "", start: last?.start ?? "", end: last?.end ?? "" }];
      const next = new Date(`${last.date}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 7);
      return [...r, { date: next.toISOString().slice(0, 10), start: last.start, end: last.end }];
    });

  return (
    <form action={submit} className="space-y-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre" className="sm:col-span-2">
          <Input name="name" required minLength={2} maxLength={80} defaultValue={values.name} placeholder="Taller de automaquillaje" />
        </Field>
        <Field label="Descripción (opcional)" hint="Qué se aprende, qué traer." className="sm:col-span-2">
          <Textarea name="description" rows={3} maxLength={2000} defaultValue={values.description} />
        </Field>
        <Field label="Lo da" hint={locked ? "Ya hay gente anotada: no se puede cambiar." : undefined}>
          {locked && <input type="hidden" name="staffId" value={values.staffId} />}
          <Select name="staffId" required defaultValue={values.staffId} disabled={locked}>
            <option value="" disabled>
              Elegí quién
            </option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        {locations.length > 1 && (
          <Field label="Sucursal">
            <Select name="locationId" defaultValue={values.locationId}>
              <option value="">Sin sucursal</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Cupo" hint="Cuántas personas como máximo.">
          <Input name="capacity" type="number" inputMode="numeric" required min={1} max={500} defaultValue={values.capacity} placeholder="10" />
        </Field>
        <Field label={`Precio (${currency})`} hint="El curso completo.">
          <Input name="price" inputMode="decimal" required defaultValue={values.price} placeholder="4500" />
        </Field>
        <Field label={`Seña (${currency})`} hint="Lo que paga al anotarse. Vacío: se anota sin pagar.">
          <Input name="deposit" inputMode="decimal" defaultValue={values.deposit} placeholder="1500" />
        </Field>
      </div>

      <fieldset className="space-y-3 rounded-[var(--radius-md)] bg-sunken p-3">
        <legend className="mb-1 text-sm font-medium text-ink-soft">Encuentros</legend>
        {locked ? (
          <>
            <p className="text-xs text-muted">Ya hay gente anotada para estas fechas, así que quedan como están.</p>
            <ul className="space-y-1 text-sm text-ink">
              {values.sessions.map((s, i) => (
                <li key={i} className="tabular-nums">
                  {s.date} · {s.start}–{s.end}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="text-xs text-muted">Esas horas quedan bloqueadas en la agenda de quien lo da.</p>
            {rows.map((row, i) => (
              <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                {/* Phones: the date and its remove button, then the two times side by side. */}
                <div className="col-span-2 flex items-end gap-2 sm:contents">
                  <Field label={`Encuentro ${i + 1}`} className="min-w-0 flex-1">
                    <Input className="min-w-0" name="sessionDate" type="date" min={today} value={row.date} onChange={(e) => setRow(i, "date", e.target.value)} required />
                  </Field>
                  <button
                    type="button"
                    onClick={() => setRows((r) => r.filter((_, j) => j !== i))}
                    disabled={rows.length === 1}
                    className="mb-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sunken hover:text-critical disabled:opacity-30 sm:order-last"
                    aria-label={`Quitar encuentro ${i + 1}`}
                  >
                    <Icon name="x" className="size-4" />
                  </button>
                </div>
                <Field label="Desde" className="min-w-0">
                  <Input className="min-w-0 px-2" name="sessionStart" type="time" value={row.start} onChange={(e) => setRow(i, "start", e.target.value)} required />
                </Field>
                <Field label="Hasta" className="min-w-0">
                  <Input className="min-w-0 px-2" name="sessionEnd" type="time" value={row.end} onChange={(e) => setRow(i, "end", e.target.value)} required />
                </Field>
              </div>
            ))}
            <button type="button" onClick={addRow} className="text-sm font-medium text-accent underline-offset-4 hover:underline">
              + Agregar encuentro
            </button>
          </>
        )}
      </fieldset>

      {state?.message && <p className={`text-sm ${state.ok ? "text-positive" : "text-critical"}`}>{state.message}</p>}
      <SubmitButton pendingLabel="Guardando…">{values.id ? "Guardar cambios" : "Crear curso"}</SubmitButton>
    </form>
  );
}
