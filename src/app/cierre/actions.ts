"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { dailyCloses, transactions } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { getDailyClose } from "@/lib/data";
import { categorizeSchema, closeDaySchema, dayField, firstError, readCountsAsOwn, updateTransactionSchema } from "@/lib/validation";

function refresh() {
  revalidatePath("/cierre");
  revalidatePath("/");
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

export async function deleteTransaction(formData: FormData) {
  await requireSession();
  const id = z.uuid().parse(formData.get("id"));
  if ("error" in (await editableDay(id))) return;
  await db.delete(transactions).where(eq(transactions.id, id));
  refresh();
}

export async function closeDay(formData: FormData) {
  await requireSession();
  const v = closeDaySchema.parse({
    date: formData.get("date"),
    cashCounted: formData.get("cashCounted") || undefined,
    note: formData.get("note") || undefined,
  });
  await db
    .insert(dailyCloses)
    .values({ date: v.date, cashCountedMinor: v.cashCounted, note: v.note })
    .onConflictDoUpdate({
      target: dailyCloses.date,
      set: { cashCountedMinor: v.cashCounted, note: v.note, closedAt: new Date() },
    });
  refresh();
}

export async function reopenDay(formData: FormData) {
  await requireSession();
  const date = dayField.parse(formData.get("date"));
  await db.delete(dailyCloses).where(eq(dailyCloses.date, date));
  refresh();
}
