"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { fxRates, transactions } from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { getDailyClose } from "@/lib/data";
import { occurredAtForDay, todayCR } from "@/lib/periods";
import { firstError, newExpenseSchema } from "@/lib/validation";

export type ExpenseState = { ok?: boolean; error?: string; savedAt?: number };

export async function createExpense(_prev: ExpenseState, formData: FormData): Promise<ExpenseState> {
  await requireSession();
  const parsed = newExpenseSchema.safeParse({
    amount: formData.get("amount"),
    currency: formData.get("currency") || undefined,
    method: formData.get("method"),
    categoryId: formData.get("categoryId"),
    note: formData.get("note") || undefined,
    date: formData.get("date") || undefined,
    fxRate: formData.get("fxRate") || undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const v = parsed.data;

  if (v.currency === "USD" && !v.fxRate) return { error: "Ingresá el tipo de cambio" };

  const today = todayCR();
  const localDate = v.date ?? today;
  if (await getDailyClose(localDate)) return { error: "El día está cerrado. Reabrilo en el cierre para agregar gastos." };
  const occurredAt = occurredAtForDay(localDate);

  await db.insert(transactions).values({
    occurredAt,
    localDate,
    amountMinor: v.amount,
    currency: v.currency,
    fxRate: v.currency === "USD" ? v.fxRate! : null,
    method: v.method,
    categoryId: v.categoryId,
    note: v.note,
    source: "manual",
    status: "confirmed",
  });

  if (v.currency === "USD" && v.fxRate) {
    await db
      .insert(fxRates)
      .values({ date: today, rate: v.fxRate })
      .onConflictDoUpdate({ target: fxRates.date, set: { rate: v.fxRate } });
  }

  revalidatePath("/");
  revalidatePath("/cierre");
  return { ok: true, savedAt: Date.now() };
}
