"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { formatCRC } from "@/lib/money";
import { closeDay, type EditState } from "./actions";

export function CloseDayForm({
  day,
  expectedMinor,
  pendingCount,
}: {
  day: string;
  /** Efectivo esperado según el conteo anterior; null si no hay conteo. */
  expectedMinor: number | null;
  pendingCount: number;
}) {
  const [state, action] = useActionState<EditState, FormData>(closeDay, {});
  // Controlados: React limpia el formulario al terminar la acción y, con un error, se perdería lo escrito.
  const [cash, setCash] = useState("");
  const [note, setNote] = useState("");

  return (
    <form action={action} className="card space-y-3">
      <input type="hidden" name="date" value={day} />
      <div>
        <label className="label" htmlFor="cashCounted">
          Efectivo en billetera (opcional)
        </label>
        <input
          id="cashCounted"
          name="cashCounted"
          inputMode="decimal"
          placeholder="₡"
          value={cash}
          onChange={(e) => setCash(e.target.value)}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "close-error" : undefined}
          className="field"
        />
        {state.error && (
          <p id="close-error" role="alert" className="mt-1 text-sm text-bad">
            {state.error}
          </p>
        )}
        {expectedMinor !== null && (
          <p className="mt-1 text-xs text-muted">Esperado según el conteo anterior: {formatCRC(expectedMinor)}</p>
        )}
      </div>
      <input
        name="note"
        placeholder="Nota del día (opcional)"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="field"
      />
      {pendingCount > 0 && <p className="text-sm text-warn">Tenés {pendingCount} movimiento(s) sin categoría.</p>}
      <p className="text-xs text-muted">
        Antes de cerrar podés corregir montos o métodos con el lápiz de cada movimiento. Después de cerrar, reabrí el día
        para editar.
      </p>
      <SubmitButton pendingText="Cerrando…">Cerrar el día</SubmitButton>
    </form>
  );
}
