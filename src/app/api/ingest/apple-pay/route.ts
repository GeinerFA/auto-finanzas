import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { dailyCloses, transactions } from "@/db/schema";
import { latestFxRate } from "@/lib/data";
import { toCRDate } from "@/lib/periods";
import { bearerMatches } from "@/lib/session";
import { applePayIngestSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Recibe el gasto desde el Atajo de iOS (automatización "Transacción" de Wallet). */
export async function POST(req: Request) {
  if (!bearerMatches(req.headers.get("authorization"), process.env.INGEST_TOKEN)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = applePayIngestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos", issues: parsed.error.issues }, { status: 400 });
  }
  const v = parsed.data;

  // Moneda explícita, o deducida del texto del monto ("$25.99", "USD 25.99").
  const currency =
    v.currency === "USD" || v.currency === "CRC"
      ? v.currency
      : /\$|usd/i.test(v.amount.raw) && !/₡|crc/i.test(v.amount.raw)
        ? "USD"
        : "CRC";

  let occurredAt = new Date();
  if (v.date) {
    const d = new Date(v.date);
    // Solo aceptamos fechas razonables (últimos 7 días, no futuras).
    if (!Number.isNaN(d.getTime()) && d.getTime() <= Date.now() + 60_000 && Date.now() - d.getTime() < 7 * 86_400_000) {
      occurredAt = d;
    }
  }

  const fxRate = currency === "USD" ? await latestFxRate() : null;

  const localDate = toCRDate(occurredAt);

  // Un cobro real no se rechaza: si su día ya estaba cerrado, se reabre para poder categorizarlo.
  // Las dos operaciones van en una sola transacción.
  const [[row], reopened] = await db.batch([
    db
      .insert(transactions)
      .values({
        occurredAt,
        localDate,
        amountMinor: v.amount.minor,
        currency,
        fxRate,
        method: "apple_pay",
        merchant: v.merchant || null,
        cardName: v.card || null,
        source: "shortcut",
        status: "pending",
      })
      .returning({ id: transactions.id }),
    db.delete(dailyCloses).where(eq(dailyCloses.date, localDate)).returning({ date: dailyCloses.date }),
  ]);

  return NextResponse.json({ ok: true, id: row?.id, reopened: reopened.length > 0 }, { status: 201 });
}
