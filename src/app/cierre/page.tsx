import { and, desc, eq, gt, isNotNull, lt, lte } from "drizzle-orm";
import Link from "next/link";
import { AnimatedCRC } from "@/components/animated-number";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { db } from "@/db";
import { dailyCloses, transactions, type PaymentMethod } from "@/db/schema";
import {
  getActivePlanned,
  getCategories,
  getDailyClose,
  getPlannedPayments,
  getTransactionsInRange,
  getUnclosedDays,
  latestFxRate,
  ownCRC,
  txCRC,
} from "@/lib/data";
import { formatCRC, formatMoney, METHOD_LABELS } from "@/lib/money";
import { addDays, daysInMonth, formatDayLong, formatTimeCR, isYmd, monthKey, parseYmd, todayCR, ymd } from "@/lib/periods";
import { scheduleDues } from "@/lib/plan";
import { closeDay, reopenDay } from "./actions";
import { CategorizeChips, type PlannedOption } from "./categorize-chips";
import { TransactionRow } from "./transaction-row";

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

  const { year, month } = parseYmd(day);
  const monthStart = ymd(year, month, 1);
  const monthEnd = ymd(year, month, daysInMonth(year, month));

  const [txs, categories, close, rate, unclosed, planned, payments] = await Promise.all([
    getTransactionsInRange(day, day),
    getCategories(),
    getDailyClose(day),
    latestFxRate(),
    getUnclosedDays(today),
    getActivePlanned(),
    getPlannedPayments(monthStart, monthEnd),
  ]);

  // Pagos planeados del mes del día, para usar un movimiento (ej. de Apple Pay) como uno de ellos.
  const paidByKey = new Map(payments.map((p) => [`${p.plannedExpenseId}|${p.dueDate}`, p]));
  const plannedOptions: PlannedOption[] = planned
    .flatMap((p) =>
      // El monto esperado incluye lo que se arrastra del pago anterior del mes.
      scheduleDues(p, monthStart, monthEnd, (date) => paidByKey.get(`${p.id}|${date}`)?.amountMinor ?? null).map(
        (d) => ({
          plannedId: p.id,
          name: p.name,
          dueDate: d.date,
          amountMinor: d.expectedMinor,
          paidAmountMinor: d.paidMinor,
        }),
      ),
    )
    // Primero lo que falta pagar, por fecha.
    .sort((a, b) => Number(a.paidAmountMinor !== null) - Number(b.paidAmountMinor !== null) || a.dueDate.localeCompare(b.dueDate));
  // Otros días pendientes; se sugiere el más antiguo primero (así el efectivo esperado cuadra en orden).
  const otherUnclosed = unclosed.filter((u) => u !== day);
  const nextUnclosed = otherUnclosed.at(-1);
  const expected = await expectedCash(day, rate);
  const categoryOptions = categories.map((c) => ({ id: c.id, name: c.name }));

  const pending = txs.filter((t) => t.status === "pending");
  const total = txs.reduce((s, t) => s + ownCRC(t, rate), 0);
  const groups = METHOD_ORDER.map((m) => {
    const items = txs.filter((t) => t.method === m);
    return { method: m, items, total: items.reduce((s, t) => s + ownCRC(t, rate), 0) };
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

      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/cierre/dias?m=${monthKey(day)}`}
          className="btn-ghost min-h-9 gap-1.5 px-3 text-sm"
        >
          <Icon name="calendar" className="size-4" />
          Ver todos los días
        </Link>
        {day !== today && (
          <Link href="/cierre" className="text-sm font-medium text-brand underline-offset-2 hover:underline">
            Ir a hoy
          </Link>
        )}
      </div>

      {otherUnclosed.length > 0 && nextUnclosed && (
        <Link
          href={`/cierre?d=${nextUnclosed}`}
          className="card-link group flex items-center justify-between gap-3 border-warn/50 py-3"
        >
          <span className="flex items-center gap-2 text-sm">
            <span className="size-2 shrink-0 animate-pulse rounded-full bg-warn" />
            <span>
              {otherUnclosed.length === 1 ? "Tenés 1 día sin cerrar" : `Tenés ${otherUnclosed.length} días sin cerrar`}
              <span className="block text-xs text-muted capitalize">{formatDayLong(nextUnclosed)}</span>
            </span>
          </span>
          <Icon name="chevronRight" className="size-4 shrink-0 text-warn transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}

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
              <CategorizeChips
                txId={t.id}
                amountMinor={txCRC(t, rate)}
                categories={categoryOptions}
                planned={plannedOptions}
              />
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
              {g.items.map((t) => (
                <TransactionRow
                  key={t.id}
                  tx={{
                    id: t.id,
                    amountMinor: t.amountMinor,
                    currency: t.currency,
                    method: t.method,
                    categoryId: t.categoryId,
                    merchant: t.merchant,
                    cardName: t.cardName,
                    note: t.note,
                    countsAsOwn: t.countsAsOwn,
                  }}
                  categories={categoryOptions}
                  editable={!close}
                />
              ))}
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
          {nextUnclosed && (
            <Link href={`/cierre?d=${nextUnclosed}`} className="btn-primary w-full">
              Siguiente día sin cerrar
              <Icon name="chevronRight" className="size-4" />
            </Link>
          )}
          <form action={reopenDay}>
            <input type="hidden" name="date" value={day} />
            <SubmitButton className="btn-ghost w-full" pendingText="Abriendo…">
              <Icon name="pencil" className="size-4" />
              Editar día
            </SubmitButton>
            <p className="mt-1.5 text-center text-xs text-muted">
              Lo reabre para corregir movimientos, efectivo o nota. Después volvé a cerrarlo.
            </p>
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
          <p className="text-xs text-muted">
            Antes de cerrar podés corregir montos o métodos con el lápiz de cada movimiento. Después de cerrar, reabrí el
            día para editar.
          </p>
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
