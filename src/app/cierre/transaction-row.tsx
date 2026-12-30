"use client";

import { useActionState, useEffect, useState } from "react";
import { Icon, Spinner } from "@/components/icons";
import { ConfirmButton } from "@/components/confirm-button";
import { SuccessToast } from "@/components/toast";
import type { Currency, PaymentMethod } from "@/db/schema";
import { formatMoney, METHOD_LABELS } from "@/lib/money";
import { deleteTransaction, updateTransaction, type EditState } from "./actions";

const METHODS: PaymentMethod[] = ["efectivo", "sinpe", "apple_pay", "tarjeta", "transferencia"];

/** Igual que `duration-200` del cierre del editor. */
const CLOSE_MS = 200;

export type RowTx = {
  id: string;
  amountMinor: number;
  currency: Currency;
  method: PaymentMethod;
  categoryId: number | null;
  merchant: string | null;
  cardName: string | null;
  note: string | null;
  countsAsOwn: boolean;
};

/** Céntimos → texto editable: 1250000 → "12500", 2599 → "25.99". */
function toInput(minor: number): string {
  const units = Math.trunc(minor / 100);
  const cents = minor % 100;
  return cents === 0 ? String(units) : `${units}.${String(cents).padStart(2, "0")}`;
}

export function TransactionRow({
  tx,
  categories,
  editable,
}: {
  tx: RowTx;
  categories: { id: number; name: string }[];
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Sigue montado mientras se cierra, para que la salida también se vea.
  const [mounted, setMounted] = useState(false);
  const [state, action, pending] = useActionState<EditState, FormData>(updateTransaction, {});
  const cat = categories.find((c) => c.id === tx.categoryId);

  // Al guardar bien, cerrar el editor.
  useEffect(() => {
    if (state.ok) setOpen(false);
  }, [state.savedAt, state.ok]);

  useEffect(() => {
    if (open) return setMounted(true);
    const timer = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open]);

  const formId = `edit-${tx.id}`;

  return (
    <li className="py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm">
            {cat ? cat.name : "Pendiente"}
            {tx.merchant ? ` · ${tx.merchant}` : ""}
          </p>
          {!tx.countsAsOwn && (
            <span className="mt-0.5 inline-block rounded-full bg-line/60 px-2 py-0.5 text-xs font-medium text-muted">
              No cuenta en tus gastos
            </span>
          )}
          {tx.note && <p className="truncate text-xs text-muted">{tx.note}</p>}
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm font-medium whitespace-nowrap">{formatMoney(tx.amountMinor, tx.currency)}</span>
          {editable && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={formId}
              aria-label={open ? "Cerrar edición" : "Editar movimiento"}
              className={`btn size-8 min-h-0 px-0 ${open ? "bg-brand/15 text-brand" : "text-muted hover:bg-line/50 hover:text-ink"}`}
            >
              <Icon name={open ? "x" : "pencil"} className="size-4" />
            </button>
          )}
        </div>
      </div>

      {editable && (
        <div
          inert={!open}
          className={`grid transition-[grid-template-rows,opacity] ease-(--ease-out-expo) ${
            open ? "grid-rows-[1fr] opacity-100 duration-250" : "grid-rows-[0fr] opacity-0 duration-200"
          }`}
        >
          <div className="overflow-hidden">
            {(open || mounted) && (
              <div className="mt-2 space-y-3 rounded-xl border border-line bg-bg/60 p-3">
                <form id={formId} action={action} className="space-y-3">
                  <input type="hidden" name="id" value={tx.id} />

                  {tx.cardName && (
                    <p className="flex items-center gap-1.5 text-sm text-muted">
                      <span className="label mb-0">Tarjeta</span>
                      <span className="truncate font-medium text-ink">{tx.cardName}</span>
                    </p>
                  )}

                  <label className="block">
                    <span className="label">Monto</span>
                    <span className="flex items-center gap-2">
                      <span className="text-lg font-semibold text-muted">{tx.currency === "USD" ? "$" : "₡"}</span>
                      <input
                        name="amount"
                        inputMode="decimal"
                        autoComplete="off"
                        defaultValue={toInput(tx.amountMinor)}
                        required
                        autoFocus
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
                            defaultChecked={m === tx.method}
                            className="peer sr-only"
                          />
                          <span className="chip">{METHOD_LABELS[m]}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="label">Categoría</span>
                      <select name="categoryId" defaultValue={tx.categoryId ?? ""} className="field">
                        <option value="">Sin categoría</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="label">Nota</span>
                      <input name="note" defaultValue={tx.note ?? ""} maxLength={200} className="field" />
                    </label>
                  </div>

                  <label className="flex items-start gap-3">
                    <input type="hidden" name="countsAsOwnSent" value="1" />
                    <input
                      type="checkbox"
                      name="countsAsOwn"
                      value="1"
                      defaultChecked={tx.countsAsOwn}
                      className="mt-0.5 size-5 shrink-0 accent-(--color-brand)"
                    />
                    <span className="text-sm">
                      <span className="block font-medium">Cuenta para mis finanzas</span>
                      <span className="text-muted">Desmarcalo si fue con una tarjeta que no es tuya.</span>
                    </span>
                  </label>

                  {state.error &&<p className="animate-fade-up text-sm text-bad">{state.error}</p>}
                </form>

                <div className="flex gap-2">
                  <ConfirmButton
                    action={deleteTransaction}
                    fields={{ id: tx.id }}
                    title="¿Borrar este movimiento?"
                    message={`${tx.merchant ?? cat?.name ?? METHOD_LABELS[tx.method]}, ${formatMoney(tx.amountMinor, tx.currency)}. No se puede deshacer.`}
                    confirmLabel="Borrar"
                    className="btn border border-bad/30 px-3 text-bad hover:bg-bad/10"
                    ariaLabel="Borrar movimiento"
                  >
                    <Icon name="trash" className="size-4" />
                  </ConfirmButton>
                  <button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1">
                    Cancelar
                  </button>
                  <button type="submit" form={formId} disabled={pending} className="btn-primary flex-1">
                    {pending ? (
                      <>
                        <Spinner /> Guardando…
                      </>
                    ) : (
                      "Guardar"
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {state.ok && state.savedAt && <SuccessToast savedAt={state.savedAt} message="Movimiento actualizado" />}
    </li>
  );
}
