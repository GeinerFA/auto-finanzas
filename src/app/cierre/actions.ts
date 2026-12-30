"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { dailyCloses, plannedExpenses, plannedPayments, transactions } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { getDailyClose } from "@/lib/data";
import { paymentDueDates } from "@/lib/plan";
import {
  categorizeSchema,
  closeDaySchema,
  dayField,
  firstError,
  linkPlannedSchema,
  readCountsAsOwn,
  updateTransactionSchema,
} from "@/lib/validation";

function refresh() {
  revalidatePath("/cierre");
  revalidatePath("/");
  revalidatePath("/plan");
}

/** Devuelve el día del movimiento si existe y su día sigue abierto; si no, un mensaje de error. */
async function editableDay(id: string): Promise<{ day: string } | { error: string }> {
  const [tx] = await db
    .select({ localDate: transactions.localDate })
    .from(transactions)
    .where(eq(transactions.id, id))
    .limit(1);
  if (!tx) return { error: "El movimiento ya no existe" };
  if (await getDailyClose(tx.localDate)) return { error: "El día está cerrado. Reabrilo para editar." };
  return { day: tx.localDate };
}

/** Violación de índice único en Postgres; Drizzle puede envolver el error original en `cause`. */
function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export type EditState = { ok?: boolean; error?: string; savedAt?: number };

export async function updateTransaction(_prev: EditState, formData: FormData): Promise<EditState> {
  await requireSession();
  const parsed = updateTransactionSchema.safeParse({
    id: formData.get("id"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    categoryId: formData.get("categoryId") || undefined,
    note: formData.get("note") || undefined,
    countsAsOwn: readCountsAsOwn(formData),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;

  const check = await editableDay(v.id);
  if ("error" in check) return { error: check.error };

  await db
    .update(transactions)
    .set({
      amountMinor: v.amount,
      method: v.method,
      categoryId: v.categoryId,
      note: v.note,
      countsAsOwn: v.countsAsOwn,
      // Con categoría queda revisado; sin categoría vuelve a pendiente.
      status: v.categoryId ? "confirmed" : "pending",
    })
    .where(eq(transactions.id, v.id));
  refresh();
  return { ok: true, savedAt: Date.now() };
}

export async function categorize(formData: FormData) {
  await requireSession();
  const parsed = categorizeSchema.safeParse({
    id: formData.get("id"),
    categoryId: formData.get("categoryId"),
    note: formData.get("note") || undefined,
    countsAsOwn: readCountsAsOwn(formData),
  });
  // Un dato inválido no debe tumbar la página: se ignora y el movimiento sigue pendiente.
  if (!parsed.success) return;
  const v = parsed.data;
  if ("error" in (await editableDay(v.id))) return;
  await db
    .update(transactions)
    // La nota solo se escribe si vino una: categorizar con un chip no borra la existente.
    .set({ categoryId: v.categoryId, status: "confirmed", countsAsOwn: v.countsAsOwn, ...(v.note ? { note: v.note } : {}) })
    .where(eq(transactions.id, v.id));
  refresh();
}

/**
 * Usa un movimiento existente (ej. de Apple Pay) como pago de una fecha de un gasto planeado, para no
 * registrarlo dos veces: toma la categoría del plan y queda revisado. Si esa fecha ya estaba marcada con
 * otro movimiento, ese otro se borra y este lo reemplaza.
 */
export async function linkToPlanned(_prev: EditState, formData: FormData): Promise<EditState> {
  await requireSession();
  const parsed = linkPlannedSchema.safeParse({
    id: formData.get("id"),
    plannedId: formData.get("plannedId"),
    dueDate: formData.get("dueDate"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;

  const check = await editableDay(v.id);
  if ("error" in check) return { error: check.error };

  const [planned] = await db.select().from(plannedExpenses).where(eq(plannedExpenses.id, v.plannedId)).limit(1);
  if (!planned || !planned.active) return { error: "El gasto planeado ya no existe" };
  if (!paymentDueDates(planned, v.dueDate, v.dueDate).includes(v.dueDate)) {
    return { error: "Ese gasto no tiene un pago en esa fecha" };
  }

  const [alreadyLinked] = await db
    .select({ id: plannedPayments.id })
    .from(plannedPayments)
    .where(eq(plannedPayments.transactionId, v.id))
    .limit(1);
  if (alreadyLinked) return { error: "Este movimiento ya es el pago de otro gasto planeado" };

  const [previous] = await db
    .select({ txId: transactions.id, localDate: transactions.localDate, source: transactions.source })
    .from(plannedPayments)
    .innerJoin(transactions, eq(transactions.id, plannedPayments.transactionId))
    .where(and(eq(plannedPayments.plannedExpenseId, planned.id), eq(plannedPayments.dueDate, v.dueDate)))
    .limit(1);
  if (previous) {
    // Solo se reemplaza un pago registrado a mano; uno que vino del Atajo es un cobro real que no se borra.
    if (previous.source !== "manual") return { error: "Ese pago ya está cubierto por otro movimiento de Apple Pay" };
    if (await getDailyClose(previous.localDate)) {
      return { error: "El pago ya marcado está en un día cerrado. Reabrilo para reemplazarlo." };
    }
  }

  const link = db
    .insert(plannedPayments)
    .values({ plannedExpenseId: planned.id, dueDate: v.dueDate, transactionId: v.id });
  const confirm = db
    .update(transactions)
    .set({ categoryId: planned.categoryId, status: "confirmed", countsAsOwn: true })
    .where(eq(transactions.id, v.id));
  try {
    // Todo o nada (`batch` es una transacción): si ligar falla, el movimiento anterior no se pierde.
    if (previous) {
      // Borrar el movimiento anterior borra también su pago (ON DELETE CASCADE).
      await db.batch([db.delete(transactions).where(eq(transactions.id, previous.txId)), link, confirm]);
    } else {
      await db.batch([link, confirm]);
    }
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "Ese pago ya estaba marcado" };
    throw err;
  }
  refresh();
  return { ok: true, savedAt: Date.now() };
}

export async function deleteTransaction(formData: FormData) {
  await requireSession();
  const id = z.uuid().parse(formData.get("id"));
  if ("error" in (await editableDay(id))) return;
  await db.delete(transactions).where(eq(transactions.id, id));
  refresh();
}

export async function closeDay(_prev: EditState, formData: FormData): Promise<EditState> {
  await requireSession();
  const parsed = closeDaySchema.safeParse({
    date: formData.get("date"),
    cashCounted: formData.get("cashCounted") || undefined,
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;
  await db
    .insert(dailyCloses)
    .values({ date: v.date, cashCountedMinor: v.cashCounted, note: v.note })
    .onConflictDoUpdate({
      target: dailyCloses.date,
      set: { cashCountedMinor: v.cashCounted, note: v.note, closedAt: new Date() },
    });
  refresh();
  return { ok: true, savedAt: Date.now() };
}

export async function reopenDay(formData: FormData) {
  await requireSession();
  const date = dayField.parse(formData.get("date"));
  await db.delete(dailyCloses).where(eq(dailyCloses.date, date));
  refresh();
}
