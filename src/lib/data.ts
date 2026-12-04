import "server-only";
import { and, asc, desc, eq, gte, isNull, lt, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  budgets,
  categories,
  dailyCloses,
  fxRates,
  monthlyIncomes,
  plannedExpenses,
  plannedPayments,
  transactions,
  type Transaction,
} from "@/db/schema";
import { toCRCMinor } from "./money";
import type { Quincena } from "./periods";
import { amountInRange } from "./plan";

export async function getCategories() {
  return db.select().from(categories).where(eq(categories.active, true)).orderBy(asc(categories.sort));
}

export async function latestFxRate(): Promise<string | null> {
  const [row] = await db.select({ rate: fxRates.rate }).from(fxRates).orderBy(desc(fxRates.date)).limit(1);
  return row?.rate ?? null;
}

export async function getTransactionsInRange(start: string, end: string) {
  return db
    .select()
    .from(transactions)
    .where(and(gte(transactions.localDate, start), lte(transactions.localDate, end)))
    .orderBy(desc(transactions.occurredAt));
}

/** Monto en céntimos CRC; USD sin tipo de cambio usa el último guardado (o 0 si no hay ninguno). */
export function txCRC(tx: Pick<Transaction, "amountMinor" | "currency" | "fxRate">, fallbackRate: string | null) {
  if (tx.currency === "CRC") return tx.amountMinor;
  const rate = tx.fxRate ?? fallbackRate;
  return rate ? toCRCMinor(tx.amountMinor, "USD", rate) : 0;
}

/** Monto en céntimos CRC que suma a las finanzas propias: 0 si fue con una tarjeta ajena. */
export function ownCRC(
  tx: Pick<Transaction, "amountMinor" | "currency" | "fxRate" | "countsAsOwn">,
  fallbackRate: string | null,
) {
  return tx.countsAsOwn ? txCRC(tx, fallbackRate) : 0;
}

/** Pagos hechos de gastos planeados con `due_date` en [start, end], con el monto real (CRC) del movimiento. */
export async function getPlannedPayments(start: string, end: string) {
  const rows = await db
    .select({
      plannedExpenseId: plannedPayments.plannedExpenseId,
      dueDate: plannedPayments.dueDate,
      tx: transactions,
    })
    .from(plannedPayments)
    .innerJoin(transactions, eq(transactions.id, plannedPayments.transactionId))
    .where(and(gte(plannedPayments.dueDate, start), lte(plannedPayments.dueDate, end)));
  const rate = await latestFxRate();
  return rows.map((r) => ({
    plannedExpenseId: r.plannedExpenseId,
    dueDate: r.dueDate,
    paidOn: r.tx.localDate,
    amountMinor: ownCRC(r.tx, rate),
  }));
}

export async function getDailyClose(day: string) {
  const [row] = await db.select().from(dailyCloses).where(eq(dailyCloses.date, day)).limit(1);
  return row ?? null;
}

/** Ingreso del mes; si no hay registro, hereda el último mes anterior. */
export async function incomeForMonth(month: string): Promise<{ amountMinor: number; fromMonth: string } | null> {
  const [row] = await db
    .select()
    .from(monthlyIncomes)
    .where(lte(monthlyIncomes.month, month))
    .orderBy(desc(monthlyIncomes.month))
    .limit(1);
  return row ? { amountMinor: row.amountMinor, fromMonth: row.month } : null;
}

export async function getActivePlanned() {
  return db
    .select()
    .from(plannedExpenses)
    .where(eq(plannedExpenses.active, true))
    .orderBy(asc(plannedExpenses.categoryId), asc(plannedExpenses.name));
}

/**
 * Presupuesto por categoría para una quincena:
 * ajuste manual en `budgets` si existe; si no, suma de gastos planeados en ese rango.
 */
export async function quincenaBudget(q: Quincena): Promise<Map<number, { amountMinor: number; manual: boolean }>> {
  const [manual, planned] = await Promise.all([
    db.select().from(budgets).where(eq(budgets.periodKey, q.key)),
    getActivePlanned(),
  ]);
  const out = new Map<number, { amountMinor: number; manual: boolean }>();
  for (const p of planned) {
    const v = amountInRange(p, q.start, q.end);
    const prev = out.get(p.categoryId)?.amountMinor ?? 0;
    out.set(p.categoryId, { amountMinor: prev + v, manual: false });
  }
  for (const b of manual) out.set(b.categoryId, { amountMinor: b.amountMinor, manual: true });
  return out;
}

/**
 * Días anteriores a `before` que tienen movimientos y no se cerraron (más recientes primero).
 * Un día sin movimientos no cuenta como pendiente.
 */
export async function getUnclosedDays(before: string, limit = 60): Promise<string[]> {
  const rows = await db
    .selectDistinct({ day: transactions.localDate })
    .from(transactions)
    .leftJoin(dailyCloses, eq(dailyCloses.date, transactions.localDate))
    .where(and(lt(transactions.localDate, before), isNull(dailyCloses.date)))
    .orderBy(desc(transactions.localDate))
    .limit(limit);
  return rows.map((r) => r.day);
}

export type DaySummary = { totalMinor: number; count: number; pending: number; closed: boolean };

/** Resumen por día de un rango: total en CRC, cantidad de movimientos, pendientes y si está cerrado. */
export async function getDaySummaries(start: string, end: string): Promise<Map<string, DaySummary>> {
  const [txs, closes, rate] = await Promise.all([
    getTransactionsInRange(start, end),
    db
      .select({ date: dailyCloses.date })
      .from(dailyCloses)
      .where(and(gte(dailyCloses.date, start), lte(dailyCloses.date, end))),
    latestFxRate(),
  ]);
  const out = new Map<string, DaySummary>();
  const get = (day: string) => {
    let s = out.get(day);
    if (!s) out.set(day, (s = { totalMinor: 0, count: 0, pending: 0, closed: false }));
    return s;
  };
  for (const t of txs) {
    const s = get(t.localDate);
    s.totalMinor += ownCRC(t, rate);
    s.count++;
    if (t.status === "pending") s.pending++;
  }
  for (const c of closes) get(c.date).closed = true;
  return out;
}
