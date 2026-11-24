"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { monthlyIncomes, plannedExpenses } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { firstError, incomeSchema, plannedExpenseSchema } from "@/lib/validation";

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

/** Borrar = desactivar (se conserva el historial). */
export async function deactivatePlanned(formData: FormData) {
  await requireSession();
  const id = z.coerce.number().int().positive().parse(formData.get("id"));
  await db.update(plannedExpenses).set({ active: false }).where(eq(plannedExpenses.id, id));
  refresh();
}
