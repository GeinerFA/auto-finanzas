"use client";

import { useRef } from "react";
import { SubmitButton } from "@/components/submit-button";
import { categorize } from "./actions";

/** La categoría "Otros" pide nota y si la compra cuenta como gasto propio antes de guardar. */
const ASK_DETAILS_CATEGORY = "Otros";

export function CategorizeChips({
  txId,
  categories,
}: {
  txId: string;
  categories: { id: number; name: string }[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const other = categories.find((c) => c.name === ASK_DETAILS_CATEGORY);

  return (
    <>
      {/* Un formulario por chip: la categoría viaja en un input oculto, sin depender del botón que envía. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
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
    </>
  );
}
