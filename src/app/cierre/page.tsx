import { and, desc, eq, gt, isNotNull, lt, lte } from "drizzle-orm";
import Link from "next/link";
import { AnimatedCRC } from "@/components/animated-number";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { db } from "@/db";
import { dailyCloses, transactions, type PaymentMethod } from "@/db/schema";
import { getCategories, getDailyClose, getTransactionsInRange, latestFxRate, txCRC } from "@/lib/data";
import { formatCRC, formatMoney, METHOD_LABELS } from "@/lib/money";
import { addDays, formatDayLong, formatTimeCR, isYmd, todayCR } from "@/lib/periods";
import { categorize, closeDay, deleteTransaction, reopenDay } from "./actions";

export const dynamic = "force-dynamic";

const METHOD_ORDER: PaymentMethod[] = ["apple_pay", "efectivo", "sinpe", "tarjeta", "transferencia"];

/** Efectivo esperado = último conteo anterior − efectivo gastado desde entonces hasta `day`. */
async function expectedCash(day: string, fallbackRate: string | null) {
  const [prev] = await db
    .select()
    .from(dailyCloses)
    .where(and(lt(dailyCloses.date, day), isNotNull(dailyCloses.cashCountedMinor)))
    .orderBy(desc(dailyCloses.date))
    .limit(1);
  if (!prev || prev.cashCountedMinor === null) return null;
  const spent = await db
    .select()
    .from(transactions)
    .where(
      and(eq(transactions.method, "efectivo"), gt(transactions.localDate, prev.date), lte(transactions.localDate, day)),
    );
  const total = spent.reduce((s, t) => s + txCRC(t, fallbackRate), 0);
  return { fromDate: prev.date, amountMinor: prev.cashCountedMinor - total };
}

export default async function CierrePage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const today = todayCR();
  const day = d && isYmd(d) && d <= today ? d : today;

  const [txs, categories, close, rate] = await Promise.all([
    getTransactionsInRange(day, day),
    getCategories(),
    getDailyClose(day),
    latestFxRate(),
  ]);
  const expected = await expectedCash(day, rate);
  const catById = new Map(categories.map((c) => [c.id, c]));

  const pending = txs.filter((t) => t.status === "pending");
  const total = txs.reduce((s, t) => s + txCRC(t, rate), 0);
  const groups = METHOD_ORDER.map((m) => {
    const items = txs.filter((t) => t.method === m);
    return { method: m, items, total: items.reduce((s, t) => s + txCRC(t, rate), 0) };
  }).filter((g) => g.items.length > 0 || g.method === "efectivo" || g.method === "sinpe" || g.method === "apple_pay");

  const cashCounted = close?.cashCountedMinor ?? null;

  return (
    <div className="stagger space-y-4">
      <header className="flex items-center justify-between">
        <Link href={`/cierre?d=${addDays(day, -1)}`} className="btn-ghost px-3" aria-label="Día anterior">
          <Icon name="chevronLeft" />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-bold">Cierre del día</h1>
          <p className="text-sm text-muted capitalize">{day === today ? "Hoy, " : ""}{formatDayLong(day)}</p>
        </div>
        {day < today ? (
          <Link href={`/cierre?d=${addDays(day, 1)}`} className="btn-ghost px-3" aria-label="Día siguiente">
            <Icon name="chevronRight" />
          </Link>
        ) : (
          <span className="w-11" />
        )}
      </header>

      <section className="card flex items-end justify-between">
        <div>
          <p className="label">Total del día</p>
          <AnimatedCRC value={total} className="block text-3xl font-bold" />
          <p className="text-sm text-muted">
            {txs.length} {txs.length === 1 ? "movimiento" : "movimientos"}
          </p>
        </div>
        {close ? (
          <span key="closed" className="flex animate-pop items-center gap-1 rounded-full bg-good/15 px-3 py-1 text-sm font-medium text-good">
            <Icon name="check" className="size-4" strokeWidth={2.6} /> Cerrado
          </span>
        ) : (
          <span key="open" className="flex animate-pop items-center gap-1.5 rounded-full bg-warn/15 px-3 py-1 text-sm font-medium text-warn">
            <span className="size-2 animate-pulse rounded-full bg-warn" /> Abierto
          </span>
        )}
      </section>

      {pending.length > 0 && (
        <section className="card space-y-3 border-warn/50">
          <h2 className="font-semibold">Por categorizar ({pending.length})</h2>
          {pending.map((t) => (
            <div key={t.id} className="animate-fade-up space-y-2 border-t border-line pt-3 first-of-type:border-0 first-of-type:pt-0">
              <div className="flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.merchant ?? "Sin comercio"}</p>
                  <p className="text-xs text-muted">
                    {METHOD_LABELS[t.method]}
                    {t.cardName ? ` · ${t.cardName}` : ""} · {formatTimeCR(t.occurredAt)}
                  </p>
                </div>
                <p className="font-semibold whitespace-nowrap">{formatMoney(t.amountMinor, t.currency)}</p>
              </div>
              <form action={categorize} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                <input type="hidden" name="id" value={t.id} />
                {categories.map((c) => (
                  <SubmitButton key={c.id} name="categoryId" value={c.id} className="chip shrink-0">
                    {c.name}
                  </SubmitButton>
                ))}
              </form>
            </div>
          ))}
        </section>
      )}

      {groups.map((g) => (
        <section key={g.method} className="card">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">
              {METHOD_LABELS[g.method]}
            </h2>
            <p className="font-semibold">{formatCRC(g.total)}</p>
          </div>
          {g.items.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Nada registrado.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {g.items.map((t) => {
                const cat = t.categoryId ? catById.get(t.categoryId) : undefined;
                return (
                  <li key={t.id} className="flex animate-fade-up items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm">
                        {cat ? cat.name : "Pendiente"}
                        {t.merchant ? ` · ${t.merchant}` : ""}
                      </p>
                      {t.note && <p className="truncate text-xs text-muted">{t.note}</p>}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-medium whitespace-nowrap">
                        {formatMoney(t.amountMinor, t.currency)}
                      </span>
                      {!close && (
                        <form action={deleteTransaction}>
                          <input type="hidden" name="id" value={t.id} />
                          <SubmitButton
                            className="btn size-8 min-h-0 px-0 text-muted hover:bg-bad/10 hover:text-bad"
                            ariaLabel="Borrar movimiento"
                            pendingText=""
                          >
                            <Icon name="x" className="size-4" />
                          </SubmitButton>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!close && (g.method === "efectivo" || g.method === "sinpe") && (
            <Link
              href={`/gastos/nuevo?m=${g.method}${day !== today ? `&d=${day}` : ""}`}
              className="mt-2 inline-flex items-center gap-1 rounded-lg text-sm font-medium text-brand transition hover:gap-1.5"
            >
              <Icon name="plus" className="size-4" strokeWidth={2.4} />
              Agregar {METHOD_LABELS[g.method].toLowerCase()}
            </Link>
          )}
        </section>
      ))}

      {close ? (
        <section className="card space-y-2">
          {cashCounted !== null && (
            <p className="text-sm">
              Efectivo contado: <strong>{formatCRC(cashCounted)}</strong>
              {expected && <CashDiff counted={cashCounted} expected={expected.amountMinor} />}
            </p>
          )}
          {close.note && <p className="text-sm text-muted">{close.note}</p>}
          <form action={reopenDay}>
            <input type="hidden" name="date" value={day} />
            <SubmitButton className="btn-ghost w-full" pendingText="Reabriendo…">
              Reabrir día
            </SubmitButton>
          </form>
        </section>
      ) : (
        <form action={closeDay} className="card space-y-3">
          <input type="hidden" name="date" value={day} />
          <div>
            <label className="label" htmlFor="cashCounted">
              Efectivo en billetera (opcional)
            </label>
            <input id="cashCounted" name="cashCounted" inputMode="decimal" placeholder="₡" className="field" />
            {expected && (
              <p className="mt-1 text-xs text-muted">Esperado según el conteo anterior: {formatCRC(expected.amountMinor)}</p>
            )}
          </div>
          <input name="note" placeholder="Nota del día (opcional)" maxLength={500} className="field" />
          {pending.length > 0 && (
            <p className="text-sm text-warn">Tenés {pending.length} movimiento(s) sin categoría.</p>
          )}
          <SubmitButton pendingText="Cerrando…">Cerrar el día</SubmitButton>
        </form>
      )}
    </div>
  );
}

function CashDiff({ counted, expected }: { counted: number; expected: number }) {
  const diff = counted - expected;
  if (diff === 0) return <span className="ml-1 text-good">· cuadra</span>;
  return (
    <span className={`ml-1 ${diff < 0 ? "text-bad" : "text-warn"}`}>
      · {diff < 0 ? "faltan" : "sobran"} {formatCRC(Math.abs(diff))}
    </span>
  );
}
