import "server-only";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  budgets,
  categories,
  dailyCloses,
  fxRates,
  monthlyIncomes,
  plannedExpenses,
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
