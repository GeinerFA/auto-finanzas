"use client";

import { useActionState, useEffect, useRef } from "react";
import { Icon, Spinner } from "@/components/icons";
import { SuccessToast } from "@/components/toast";
import { updatePlannedAmount, type FormState } from "./actions";

/** Lápiz que abre una ventana centrada para cambiar el monto de un gasto planeado. */
export function EditPlannedAmount({
  plannedId,
  name,
  amountMinor,
  unit,
}: {
  plannedId: number;
  name: string;
  amountMinor: number;
  /** "por mes", "por quincena"... */
  unit: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(updatePlannedAmount, {});

  // Al guardar bien, cerrar la ventana.
  useEffect(() => {
    if (state.ok) dialogRef.current?.close();
  }, [state.savedAt, state.ok]);

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-label={`Editar monto de ${name}`}
        className="btn size-8 min-h-0 px-0 text-muted hover:bg-line/50 hover:text-ink"
      >
        <Icon name="pencil" className="size-4" />
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`amount-title-${plannedId}`}
        className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
      >
        {/* key: al cambiar el monto guardado, el campo vuelve a tomar el valor nuevo. */}
        <form key={amountMinor} action={action} className="space-y-4 p-5">
          <input type="hidden" name="id" value={plannedId} />

          <h2 id={`amount-title-${plannedId}`} className="text-lg font-semibold">
            {name}
          </h2>

          <label className="block">
            <span className="label">Monto {unit}</span>
            <span className="flex items-center gap-2">
              <span className="text-lg font-semibold text-muted">₡</span>
              <input
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                defaultValue={String(amountMinor / 100)}
                required
                className="field text-lg font-semibold"
              />
            </span>
          </label>

          <p className="text-xs text-muted">
            Cambia el plan de todos los meses. Los pagos ya marcados conservan lo que pagaste.
          </p>

          {state.error && <p className="animate-fade-up text-sm text-bad">{state.error}</p>}

          <div className="flex gap-2">
            <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost flex-1">
              Cancelar
            </button>
            <button type="submit" disabled={pending} className="btn-primary flex-1">
              {pending ? (
                <>
                  <Spinner /> Guardando…
                </>
              ) : (
                "Guardar"
              )}
            </button>
          </div>
        </form>
      </dialog>

      {state.ok && state.savedAt && <SuccessToast savedAt={state.savedAt} message="Monto actualizado" />}
    </>
  );
}
