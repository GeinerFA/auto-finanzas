"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Icon, Spinner } from "@/components/icons";
import type { PaymentMethod } from "@/db/schema";
import { formatCRC, METHOD_LABELS } from "@/lib/money";
import { markPlannedPaid, unmarkPlannedPaid, type FormState } from "./actions";

const METHODS: PaymentMethod[] = ["sinpe", "efectivo", "transferencia", "tarjeta", "apple_pay"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export type Due = { date: string; paid: { amountMinor: number; paidOn: string } | null };

/** "2026-12-05" → "5 dic". */
function shortDay(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]}`;
}

export function PaymentChecks({
  plannedId,
  name,
  amountMinor,
  dues,
  today,
}: {
  plannedId: number;
  name: string;
  amountMinor: number;
  dues: Due[];
  today: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [markState, markAction, marking] = useActionState<FormState, FormData>(markPlannedPaid, {});
  const [unmarkState, unmarkAction, unmarking] = useActionState<FormState, FormData>(unmarkPlannedPaid, {});

  // Al guardar bien, cerrar la ventana.
  useEffect(() => {
    if (markState.ok) dialogRef.current?.close();
  }, [markState.savedAt, markState.ok]);

  if (dues.length === 0) return null;

  function open(date: string) {
    setSelected(date);
    dialogRef.current?.showModal();
  }

  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap gap-1.5">
        {dues.map((d) =>
          d.paid ? (
            <form key={d.date} action={unmarkAction}>
              <input type="hidden" name="plannedId" value={plannedId} />
              <input type="hidden" name="dueDate" value={d.date} />
              <button
                type="submit"
                disabled={unmarking}
                aria-label={`Desmarcar el pago del ${shortDay(d.date)} de ${name}`}
                title={`Pagado ${formatCRC(d.paid.amountMinor)} el ${shortDay(d.paid.paidOn)}`}
                className="flex min-h-7 items-center gap-1 rounded-full bg-good/15 px-2.5 text-xs font-medium text-good transition hover:bg-good/25 disabled:opacity-60"
              >
                <Icon name="check" className="size-3.5" strokeWidth={2.6} />
                {shortDay(d.date)}
              </button>
            </form>
          ) : (
            <button
              key={d.date}
              type="button"
              onClick={() => open(d.date)}
              aria-label={`Marcar como pagado el ${shortDay(d.date)} de ${name}`}
              className="flex min-h-7 items-center gap-1 rounded-full border border-line px-2.5 text-xs text-muted transition hover:border-brand hover:text-ink"
            >
              <span className="size-3 rounded-full border border-current" />
              {shortDay(d.date)}
            </button>
          ),
        )}
      </div>
      {unmarkState.error && <p className="mt-1 animate-fade-up text-xs text-bad">{unmarkState.error}</p>}

      <dialog
        ref={dialogRef}
        aria-labelledby={`pay-title-${plannedId}`}
        className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
      >
        {selected && (
          <form key={selected} action={markAction} className="space-y-4 p-5">
            <input type="hidden" name="plannedId" value={plannedId} />
            <input type="hidden" name="dueDate" value={selected} />

            <div>
              <h2 id={`pay-title-${plannedId}`} className="text-lg font-semibold">
                {name}
              </h2>
              <p className="text-sm text-muted">Pago del {shortDay(selected)}. Se registra como gasto.</p>
            </div>

            <label className="block">
              <span className="label">Monto</span>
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

            <fieldset>
              <legend className="label">Método</legend>
              <div className="flex flex-wrap gap-2">
                {METHODS.map((m) => (
                  <label key={m}>
                    <input
                      type="radio"
                      name="method"
                      value={m}
                      defaultChecked={m === "sinpe"}
                      className="peer sr-only"
                    />
                    <span className="chip">{METHOD_LABELS[m]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="label">Fecha de pago</span>
              <input
                type="date"
                name="date"
                defaultValue={selected < today ? selected : today}
                max={today}
                required
                className="field"
              />
            </label>

            {markState.error && <p className="animate-fade-up text-sm text-bad">{markState.error}</p>}

            <div className="flex gap-2">
              <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost flex-1">
                Cancelar
              </button>
              <button type="submit" disabled={marking} className="btn-primary flex-1">
                {marking ? (
                  <>
                    <Spinner /> Guardando…
                  </>
                ) : (
                  "Marcar pagado"
                )}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
