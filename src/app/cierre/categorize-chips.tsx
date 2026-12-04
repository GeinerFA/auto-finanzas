"use client";

import { useActionState, useRef } from "react";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { formatCRC } from "@/lib/money";
import { categorize, linkToPlanned, type EditState } from "./actions";

/** La categoría "Otros" pide nota y si la compra cuenta como gasto propio antes de guardar. */
const ASK_DETAILS_CATEGORY = "Otros";
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Una fecha de pago de un gasto planeado; `paidAmountMinor` no es null si ya está marcada. */
export type PlannedOption = {
  plannedId: number;
  name: string;
  dueDate: string;
  amountMinor: number;
  paidAmountMinor: number | null;
};

/** "2026-12-05" → "5 dic". */
function shortDay(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m! - 1]}`;
}

export function CategorizeChips({
  txId,
  amountMinor,
  categories,
  planned,
}: {
  txId: string;
  /** Monto del movimiento en céntimos CRC, para resaltar el gasto planeado del mismo monto. */
  amountMinor: number;
  categories: { id: number; name: string }[];
  planned: PlannedOption[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const plannedRef = useRef<HTMLDialogElement>(null);
  const [linkState, linkAction, linking] = useActionState<EditState, FormData>(linkToPlanned, {});
  const other = categories.find((c) => c.name === ASK_DETAILS_CATEGORY);

  return (
    <>
      {/* Un formulario por chip: la categoría viaja en un input oculto, sin depender del botón que envía. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {planned.length > 0 && (
          <button
            type="button"
            onClick={() => plannedRef.current?.showModal()}
            className="chip shrink-0 gap-1 border-brand/60 text-brand"
          >
            <Icon name="calendar" className="size-4" />
            Gasto planeado
          </button>
        )}
        {categories.map((c) =>
          c.id === other?.id ? (
            <button
              key={c.id}
              type="button"
              onClick={() => dialogRef.current?.showModal()}
              className="chip shrink-0"
            >
              {c.name}
            </button>
          ) : (
            <form key={c.id} action={categorize} className="shrink-0">
              <input type="hidden" name="id" value={txId} />
              <input type="hidden" name="categoryId" value={c.id} />
              <SubmitButton className="chip shrink-0">{c.name}</SubmitButton>
            </form>
          ),
        )}
      </div>

      {other && (
        <dialog
          ref={dialogRef}
          aria-labelledby={`other-title-${txId}`}
          className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
        >
          <form action={categorize} className="space-y-4 p-5">
            <input type="hidden" name="id" value={txId} />
            <input type="hidden" name="categoryId" value={other.id} />
            <input type="hidden" name="countsAsOwnSent" value="1" />

            <h2 id={`other-title-${txId}`} className="text-lg font-semibold">
              {other.name}
            </h2>

            <label className="block">
              <span className="label">Agregar nota (opcional)</span>
              <input name="note" maxLength={200} autoComplete="off" className="field" />
            </label>

            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                name="countsAsOwn"
                value="1"
                defaultChecked
                className="mt-0.5 size-5 shrink-0 accent-(--color-brand)"
              />
              <span className="text-sm">
                <span className="block font-medium">Cuenta para mis finanzas</span>
                <span className="text-muted">
                  Desmarcalo si la compra fue con una tarjeta que no es tuya: no sumará en tus gastos.
                </span>
              </span>
            </label>

            <div className="flex gap-2">
              <button type="button" onClick={() => dialogRef.current?.close()} className="btn-ghost flex-1">
                Cancelar
              </button>
              <SubmitButton className="btn-primary flex-1" pendingText="Guardando…">
                Guardar
              </SubmitButton>
            </div>
          </form>
        </dialog>
      )}

      {planned.length > 0 && (
        <dialog
          ref={plannedRef}
          aria-labelledby={`planned-title-${txId}`}
          className="m-auto max-h-[85dvh] w-[min(92vw,26rem)] rounded-2xl border border-line bg-card p-0 text-ink shadow-xl backdrop:bg-black/50"
        >
          <div className="space-y-3 p-5">
            <div>
              <h2 id={`planned-title-${txId}`} className="text-lg font-semibold">
                ¿Qué gasto planeado es?
              </h2>
              <p className="text-sm text-muted">
                Este movimiento ({formatCRC(amountMinor)}) queda como ese pago, sin registrarlo dos veces. Si ya estaba
                marcado, lo reemplaza.
              </p>
            </div>

            <ul className="divide-y divide-line rounded-xl border border-line">
              {planned.map((p) => {
                const sameAmount = p.amountMinor === amountMinor;
                return (
                  <li key={`${p.plannedId}|${p.dueDate}`}>
                    <form action={linkAction}>
                      <input type="hidden" name="id" value={txId} />
                      <input type="hidden" name="plannedId" value={p.plannedId} />
                      <input type="hidden" name="dueDate" value={p.dueDate} />
                      <button
                        type="submit"
                        disabled={linking}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition hover:bg-line/40 disabled:opacity-60"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{p.name}</span>
                          <span className="block text-xs text-muted">
                            {shortDay(p.dueDate)}
                            {p.paidAmountMinor !== null ? (
                              <span className="text-warn"> · ya marcado ({formatCRC(p.paidAmountMinor)}), lo reemplaza</span>
                            ) : (
                              " · sin pagar"
                            )}
                          </span>
                        </span>
                        <span className={`text-sm whitespace-nowrap ${sameAmount ? "font-semibold text-good" : "text-muted"}`}>
                          {formatCRC(p.amountMinor)}
                        </span>
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>

            {linkState.error && <p className="animate-fade-up text-sm text-bad">{linkState.error}</p>}

            <button type="button" onClick={() => plannedRef.current?.close()} className="btn-ghost w-full">
              Cancelar
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
