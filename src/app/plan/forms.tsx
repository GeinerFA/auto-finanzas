"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import { Icon, Spinner } from "@/components/icons";
import { SuccessToast } from "@/components/toast";
import type { Frequency } from "@/db/schema";
import { FREQUENCY_LABELS, FREQUENCY_UNIT } from "@/lib/plan";
import { addPlanned, saveIncome, type FormState } from "./actions";

export function IncomeForm({ month, current }: { month: string; current: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveIncome, {});
  const [done, setDone] = useState(false);

  // "Listo" confirma el guardado un momento y el botón vuelve a "Guardar".
  useEffect(() => {
    if (!state.ok) return;
    setDone(true);
    const timer = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(timer);
  }, [state.savedAt, state.ok]);

  return (
    <form action={action} className="flex items-end gap-2">
      <input type="hidden" name="month" value={month} />
      <div className="flex-1">
        <label className="label" htmlFor="income">
          Ingreso del mes (₡)
        </label>
        <input
          id="income"
          name="amount"
          inputMode="decimal"
          defaultValue={current}
          onChange={() => setDone(false)}
          required
          className="field"
        />
      </div>
      <button className="btn-primary min-w-24" disabled={pending}>
        {pending ? (
          <Spinner />
        ) : done ? (
          <span key={state.savedAt} className="flex animate-pop items-center gap-1">
            <Icon name="check" className="size-4" strokeWidth={2.6} /> Listo
          </span>
        ) : (
          "Guardar"
        )}
      </button>
      {state.error && <p className="animate-fade-up text-sm text-bad">{state.error}</p>}
    </form>
  );
}

const FREQS: Frequency[] = ["mensual", "quincenal", "semanal", "diario"];

const DATE_LABEL: Record<Frequency, string> = {
  mensual: "Día de pago",
  quincenal: "Primer pago",
  semanal: "Primera semana",
  diario: "Desde",
};

export function PlannedForm({ categories, today }: { categories: { id: number; name: string }[]; today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addPlanned, {});
  const [freq, setFreq] = useState<Frequency>("mensual");
  const [weekdaysOnly, setWeekdaysOnly] = useState(false);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setFreq("mensual");
      setWeekdaysOnly(false);
    }
  }, [state.savedAt, state.ok]);

  return (
    <form ref={ref} action={action} className="space-y-3">
      <input name="name" placeholder="Ej. Alquiler, Almuerzo, Netflix" required maxLength={80} className="field" />
      <div className="grid grid-cols-2 gap-2">
        <select name="categoryId" required className="field" defaultValue="">
          <option value="" disabled>
            Categoría
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          name="frequency"
          className="field"
          value={freq}
          onChange={(e) => setFreq(e.target.value as Frequency)}
        >
          {FREQS.map((f) => (
            <option key={f} value={f}>
              {FREQUENCY_LABELS[f]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input
          name="amount"
          inputMode="decimal"
          placeholder={`₡ ${FREQUENCY_UNIT[freq]}`}
          required
          className="field"
        />
        {freq === "diario" && (
          <label className="flex animate-fade-up cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="weekdaysOnly"
              checked={weekdaysOnly}
              onChange={(e) => setWeekdaysOnly(e.target.checked)}
              className="size-5 accent-[var(--color-brand)]"
            />
            Solo L–V
          </label>
        )}
      </div>
      <DatePicker
        key={state.savedAt ?? 0}
        name="startDate"
        today={today}
        label={DATE_LABEL[freq]}
        repeat={{ frequency: freq, weekdaysOnly: freq === "diario" && weekdaysOnly }}
      />
      {state.error && <p className="animate-fade-up text-sm text-bad">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? (
          <>
            <Spinner /> Agregando…
          </>
        ) : (
          "Agregar gasto planeado"
        )}
      </button>
      {state.ok && state.savedAt && <SuccessToast savedAt={state.savedAt} message="Gasto planeado agregado" />}
    </form>
  );
}
