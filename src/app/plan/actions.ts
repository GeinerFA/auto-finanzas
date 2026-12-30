"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { monthlyIncomes, plannedExpenses, plannedPayments, transactions } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { getDailyClose } from "@/lib/data";
import { occurredAtForDay, todayCR } from "@/lib/periods";
import { paymentDueDates } from "@/lib/plan";
import {
  firstError,
  incomeSchema,
  plannedAmountSchema,
  plannedExpenseSchema,
  plannedOccurrenceSchema,
  plannedPaymentSchema,
} from "@/lib/validation";

export type FormState = { ok?: boolean; error?: string; savedAt?: number };

function refresh() {
  revalidatePath("/plan");
  revalidatePath("/");
}

export async function saveIncome(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSession();
  const parsed = incomeSchema.safeParse({ month: formData.get("month"), amount: formData.get("amount") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { month, amount } = parsed.data;
  await db
    .insert(monthlyIncomes)
    .values({ month, amountMinor: amount })
    .onConflictDoUpdate({ target: monthlyIncomes.month, set: { amountMinor: amount, updatedAt: new Date() } });
  refresh();
  return { ok: true, savedAt: Date.now() };
}

export async function addPlanned(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSession();
  const parsed = plannedExpenseSchema.safeParse({
    name: formData.get("name"),
    categoryId: formData.get("categoryId"),
    amount: formData.get("amount"),
    frequency: formData.get("frequency"),
    startDate: formData.get("startDate") || undefined,
    weekdaysOnly: formData.get("weekdaysOnly") || undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;
  await db.insert(plannedExpenses).values({
    name: v.name,
    categoryId: v.categoryId,
    amountMinor: v.amount,
    frequency: v.frequency,
    dueDay: v.dueDay,
    startDate: v.startDate,
    weekdaysOnly: v.weekdaysOnly,
  });
  refresh();
  return { ok: true, savedAt: Date.now() };
}

/** Marca como hecha una repetición de un gasto planeado: registra el gasto real con su categoría. */
export async function markPlannedPaid(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSession();
  const parsed = plannedPaymentSchema.safeParse({
    plannedId: formData.get("plannedId"),
    dueDate: formData.get("dueDate"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    date: formData.get("date"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;
  if (v.date > todayCR()) return { error: "La fecha de pago no puede ser futura" };
  if (await getDailyClose(v.date)) return { error: "El día del pago está cerrado. Reabrilo en el cierre." };

  const [planned] = await db.select().from(plannedExpenses).where(eq(plannedExpenses.id, v.plannedId)).limit(1);
  if (!planned || !planned.active) return { error: "El gasto planeado ya no existe" };
  if (!paymentDueDates(planned, v.dueDate, v.dueDate).includes(v.dueDate)) {
    return { error: "Ese gasto no tiene un pago en esa fecha" };
  }

  // El driver HTTP de Neon no tiene transacciones interactivas: si el pago ya existía, se borra el gasto recién creado.
  const [tx] = await db
    .insert(transactions)
    .values({
      occurredAt: occurredAtForDay(v.date),
      localDate: v.date,
      amountMinor: v.amount,
      currency: "CRC",
      method: v.method,
      categoryId: planned.categoryId,
      note: planned.name,
      source: "manual",
      status: "confirmed",
    })
    .returning({ id: transactions.id });
  const inserted = await db
    .insert(plannedPayments)
    .values({ plannedExpenseId: planned.id, dueDate: v.dueDate, transactionId: tx!.id })
    .onConflictDoNothing()
    .returning({ id: plannedPayments.id });
  if (inserted.length === 0) {
    await db.delete(transactions).where(eq(transactions.id, tx!.id));
    return { error: "Ese pago ya estaba marcado" };
  }

  refresh();
  revalidatePath("/cierre");
  return { ok: true, savedAt: Date.now() };
}

/** Desmarca un pago: borra el gasto real (y con él el pago). No se permite si su día está cerrado. */
export async function unmarkPlannedPaid(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSession();
  const parsed = plannedOccurrenceSchema.safeParse({
    plannedId: formData.get("plannedId"),
    dueDate: formData.get("dueDate"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;

  const [row] = await db
    .select({ txId: transactions.id, localDate: transactions.localDate })
    .from(plannedPayments)
    .innerJoin(transactions, eq(transactions.id, plannedPayments.transactionId))
    .where(and(eq(plannedPayments.plannedExpenseId, v.plannedId), eq(plannedPayments.dueDate, v.dueDate)))
    .limit(1);
  if (!row) return { ok: true, savedAt: Date.now() };
  if (await getDailyClose(row.localDate)) return { error: "El día del pago está cerrado. Reabrilo en el cierre." };

  await db.delete(transactions).where(eq(transactions.id, row.txId));
  refresh();
  revalidatePath("/cierre");
  return { ok: true, savedAt: Date.now() };
}

/**
 * Cambia el monto de un gasto planeado. Aplica a todos los meses (también a los pasados);
 * los pagos ya marcados conservan su monto real.
 */
export async function updatePlannedAmount(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSession();
  const parsed = plannedAmountSchema.safeParse({ id: formData.get("id"), amount: formData.get("amount") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;
  const updated = await db
    .update(plannedExpenses)
    .set({ amountMinor: v.amount })
    .where(and(eq(plannedExpenses.id, v.id), eq(plannedExpenses.active, true)))
    .returning({ id: plannedExpenses.id });
  if (updated.length === 0) return { error: "El gasto planeado ya no existe" };
  refresh();
  revalidatePath("/cierre");
  return { ok: true, savedAt: Date.now() };
}

/** Borrar = desactivar (se conserva el historial). */
export async function deactivatePlanned(formData: FormData) {
  await requireSession();
  const id = z.coerce.number().int().positive().parse(formData.get("id"));
  await db.update(plannedExpenses).set({ active: false }).where(eq(plannedExpenses.id, id));
  refresh();
}
