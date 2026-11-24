"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { Frequency } from "@/db/schema";
import { FREQUENCY_LABELS, FREQUENCY_UNIT } from "@/lib/plan";
import { addPlanned, saveIncome, type FormState } from "./actions";

export function IncomeForm({ month, current }: { month: string; current: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveIncome, {});
  return (
    <form action={action} className="flex items-end gap-2">
      <input type="hidden" name="month" value={month} />
      <div className="flex-1">
        <label className="label" htmlFor="income">
          Ingreso del mes (₡)
        </label>
        <input id="income" name="amount" inputMode="decimal" defaultValue={current} required className="field" />
      </div>
      <button className="btn-primary" disabled={pending}>
        {pending ? "…" : state.ok ? "✓" : "Guardar"}
      </button>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
    </form>
  );
}

const FREQS: Frequency[] = ["mensual", "quincenal", "semanal", "diario"];

export function PlannedForm({ categories }: { categories: { id: number; name: string; emoji: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addPlanned, {});
  const [freq, setFreq] = useState<Frequency>("mensual");
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      setFreq("mensual");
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
              {c.emoji} {c.name}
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
        {freq === "mensual" && (
          <input
            name="dueDay"
            type="number"
            min={1}
            max={31}
            inputMode="numeric"
            placeholder="Día de pago (opc.)"
            className="field"
          />
        )}
        {freq === "diario" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="weekdaysOnly" className="size-5 accent-[var(--color-brand)]" />
            Solo L–V
          </label>
        )}
      </div>
      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Agregando…" : "Agregar gasto planeado"}
      </button>
    </form>
  );
}
