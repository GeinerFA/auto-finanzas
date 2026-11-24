"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { dailyCloses, transactions } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { categorizeSchema, closeDaySchema, dayField } from "@/lib/validation";

function refresh() {
  revalidatePath("/cierre");
  revalidatePath("/");
}

export async function categorize(formData: FormData) {
  await requireSession();
  const v = categorizeSchema.parse({ id: formData.get("id"), categoryId: formData.get("categoryId") });
  await db
    .update(transactions)
    .set({ categoryId: v.categoryId, status: "confirmed" })
    .where(eq(transactions.id, v.id));
  refresh();
}

export async function deleteTransaction(formData: FormData) {
  await requireSession();
  const id = z.uuid().parse(formData.get("id"));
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
