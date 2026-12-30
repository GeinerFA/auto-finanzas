"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { Icon, Spinner } from "@/components/icons";
import type { PaymentMethod } from "@/db/schema";
import { formatCRC, METHOD_LABELS } from "@/lib/money";
import { linkToPlanned } from "../cierre/actions";
import { markPlannedPaid, unmarkPlannedPaid, type FormState } from "./actions";

const METHODS: PaymentMethod[] = ["sinpe", "efectivo", "transferencia", "tarjeta", "apple_pay"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Fecha de pago; `expectedMinor` ya incluye lo que se arrastra del pago anterior del mes. */
export type Due = { date: string; expectedMinor: number; paid: { amountMinor: number; paidOn: string } | null };

/** Movimiento de Apple Pay del mes que todavía no es el pago de ningún gasto planeado. */
export type LinkableTx = { id: string; merchant: string | null; localDate: string; amountMinor: number; pending: boolean };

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
  linkable,
}: {
  plannedId: number;
  name: string;
  amountMinor: number;
  dues: Due[];
  today: string;
  linkable: LinkableTx[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [markState, markAction, marking] = useActionState<FormState, FormData>(markPlannedPaid, {});
  const [unmarkState, unmarkAction, unmarking] = useActionState<FormState, FormData>(unmarkPlannedPaid, {});
  const [linkState, linkAction, linking] = useActionState<FormState, FormData>(linkToPlanned, {});

  // Al guardar bien (pago nuevo o ligado a Apple Pay), cerrar la ventana.
  useEffect(() => {
    if (markState.ok) dialogRef.current?.close();
  }, [markState.savedAt, markState.ok]);
  useEffect(() => {
    if (linkState.ok) dialogRef.current?.close();
  }, [linkState.savedAt, linkState.ok]);

  if (dues.length === 0) return null;

  // Monto esperado de la fecha elegida (incluye el arrastre del pago anterior).
  const expected = dues.find((d) => d.date === selected)?.expectedMinor ?? amountMinor;
  // Los del mismo monto que el esperado primero; el resto en el orden que vienen (más recientes primero).
  const candidates = [...linkable].sort(
    (a, b) => Number(b.amountMinor === expected) - Number(a.amountMinor === expected),
  );

  function open(date: string) {
    setSelected(date);
    dialogRef.current?.showModal();
  }

  return (
    <div className="my-2">
      <div className="flex flex-wrap gap-x-2 gap-y-4">
        {dues.map((d) =>
          d.paid ? (
            <ConfirmButton
              key={d.date}
              action={unmarkAction}
              fields={{ plannedId, dueDate: d.date }}
              title="¿Desmarcar este pago?"
              message={`Se borra el gasto de ${name} por ${formatCRC(d.paid.amountMinor)} del ${shortDay(d.paid.paidOn)}. No se puede deshacer.`}
              confirmLabel="Desmarcar"
              disabled={unmarking}
              ariaLabel={`Desmarcar el pago del ${shortDay(d.date)} de ${name}`}
              tooltip={`Pagado ${formatCRC(d.paid.amountMinor)} el ${shortDay(d.paid.paidOn)}`}
              className="tap-area flex min-h-7 items-center gap-1 rounded-full border border-transparent bg-good/15 px-2.5 text-xs font-medium text-good transition hover:bg-good/25 active:scale-[0.97] disabled:opacity-60"
            >
              <Icon name="check" className="size-3.5" strokeWidth={2.6} />
              {shortDay(d.date)}
            </ConfirmButton>
          ) : (
            <button
              key={d.date}
              type="button"
              onClick={() => open(d.date)}
              aria-label={`Marcar como pagado el ${shortDay(d.date)} de ${name}`}
              className="tap-area flex min-h-7 items-center gap-1 rounded-full border border-line px-2.5 text-xs text-muted transition hover:border-brand hover:text-ink active:scale-[0.97]"
            >
              <span className="size-3 rounded-full border border-current" />
              {shortDay(d.date)}
              {d.expectedMinor !== amountMinor && (
                <span className="font-medium text-warn">· {formatCRC(d.expectedMinor)}</span>
              )}
            </button>
          ),
        )}
      </div>
      {unmarkState.error && <p className="mt-1 animate-fade-up text-xs text-bad">{unmarkState.error}</p>}

      <dialog
        ref={dialogRef}
        aria-labelledby={`pay-title-${plannedId}`}
        className="m-auto max-h-[90dvh] w-[min(92vw,24rem)] overflow-y-auto rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
      >
        {selected && (
          <div key={selected} className="space-y-4 p-5">
            <div>
              <h2 id={`pay-title-${plannedId}`} className="text-lg font-semibold">
                {name}
              </h2>
              <p className="text-sm text-muted">
                Pago del {shortDay(selected)}: se esperan <strong className="text-ink">{formatCRC(expected)}</strong>.
              </p>
              {expected !== amountMinor && (
                <p className="text-xs text-warn">
                  {expected > amountMinor
                    ? `Incluye ${formatCRC(expected - amountMinor)} que faltaron en el pago anterior.`
                    : `${formatCRC(amountMinor - expected)} menos porque el pago anterior fue mayor.`}
                </p>
              )}
            </div>

            {candidates.length > 0 && (
              <section className="space-y-2">
                <p className="label">Ligar a un movimiento de Apple Pay</p>
                <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                  {candidates.map((t) => {
                    const sameAmount = t.amountMinor === expected;
                    return (
                      <li key={t.id}>
                        <form action={linkAction}>
                          <input type="hidden" name="id" value={t.id} />
                          <input type="hidden" name="plannedId" value={plannedId} />
                          <input type="hidden" name="dueDate" value={selected} />
                          <button
                            type="submit"
                            disabled={linking}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-line/40 disabled:opacity-60"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">{t.merchant ?? "Sin comercio"}</span>
                              <span className="block text-xs text-muted">
                                {shortDay(t.localDate)}
                                {t.pending ? " · por categorizar" : ""}
                              </span>
                            </span>
                            <span
                              className={`text-sm whitespace-nowrap ${sameAmount ? "font-semibold text-good" : "text-muted"}`}
                            >
                              {formatCRC(t.amountMinor)}
                            </span>
                          </button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
                {linkState.error && <p className="animate-fade-up text-sm text-bad">{linkState.error}</p>}
                <p className="text-xs text-muted">Toma la categoría del plan; no se registra un gasto nuevo.</p>
              </section>
            )}

          <form action={markAction} className="space-y-4">
            <input type="hidden" name="plannedId" value={plannedId} />
            <input type="hidden" name="dueDate" value={selected} />

            {candidates.length > 0 && <p className="label border-t border-line pt-3">O registrar un pago nuevo</p>}

            <label className="block">
              <span className="label">Monto</span>
              <span className="flex items-center gap-2">
                <span className="text-lg font-semibold text-muted">₡</span>
                <input
                  name="amount"
                  inputMode="decimal"
                  autoComplete="off"
                  defaultValue={String(expected / 100)}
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
          </div>
        )}
      </dialog>
    </div>
  );
}
