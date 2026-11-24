"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { PaymentMethod } from "@/db/schema";
import { METHOD_EMOJI, METHOD_LABELS } from "@/lib/money";
import { createExpense, type ExpenseState } from "../actions";

type Cat = { id: number; name: string; emoji: string };

const METHODS: PaymentMethod[] = ["efectivo", "sinpe", "tarjeta", "transferencia", "apple_pay"];

export function ExpenseForm({
  categories,
  defaultRate,
  date,
  defaultMethod,
}: {
  categories: Cat[];
  defaultRate: string | null;
  date?: string;
  defaultMethod: PaymentMethod;
}) {
  const [state, action, pending] = useActionState<ExpenseState, FormData>(createExpense, {});
  const [currency, setCurrency] = useState<"CRC" | "USD">("CRC");
  const formRef = useRef<HTMLFormElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  // Tras guardar: limpiar monto y nota, dejar método y moneda para el siguiente.
  useEffect(() => {
    if (!state.ok) return;
    const f = formRef.current;
    if (!f) return;
    (f.elements.namedItem("amount") as HTMLInputElement).value = "";
    (f.elements.namedItem("note") as HTMLInputElement).value = "";
    f.querySelectorAll<HTMLInputElement>('input[name="categoryId"]').forEach((i) => (i.checked = false));
    amountRef.current?.focus();
  }, [state.savedAt, state.ok]);

  return (
    <form ref={formRef} action={action} className="space-y-5">
      {date && <input type="hidden" name="date" value={date} />}
      <input type="hidden" name="currency" value={currency} />

      <div className="card">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrency(currency === "CRC" ? "USD" : "CRC")}
            className="btn-ghost min-w-14 text-2xl"
            aria-label="Cambiar moneda"
          >
            {currency === "CRC" ? "₡" : "$"}
          </button>
          <input
            ref={amountRef}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            autoFocus
            required
            className="w-full bg-transparent text-4xl font-bold outline-none placeholder:text-muted/40"
            style={{ fontSize: "2.25rem" }}
          />
        </div>
        {currency === "USD" && (
          <label className="mt-3 flex items-center gap-2 text-sm text-muted">
            Tipo de cambio ₡
            <input
              name="fxRate"
              inputMode="decimal"
              defaultValue={defaultRate ?? ""}
              required
              className="field max-w-32"
            />
          </label>
        )}
      </div>

      <fieldset>
        <legend className="label">Método</legend>
        <div className="flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <label key={m}>
              <input
                type="radio"
                name="method"
                value={m}
                defaultChecked={m === defaultMethod}
                className="peer sr-only"
              />
              <span className="chip">
                {METHOD_EMOJI[m]} {METHOD_LABELS[m]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Categoría</legend>
        {categories.length === 0 ? (
          <p className="text-sm text-muted">No hay categorías. Corré `npm run db:seed`.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <label key={c.id}>
                <input type="radio" name="categoryId" value={c.id} required className="peer sr-only" />
                <span className="chip">
                  {c.emoji} {c.name}
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <input name="note" placeholder="Nota (opcional)" maxLength={200} className="field" />

      {state.error && <p className="text-sm text-bad">{state.error}</p>}
      {state.ok && !pending && <p className="text-sm text-good">✓ Guardado. Podés registrar otro.</p>}

      <button className="btn-primary w-full text-lg" disabled={pending}>
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
