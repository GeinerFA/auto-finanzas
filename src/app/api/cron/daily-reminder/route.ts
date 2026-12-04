import { NextResponse } from "next/server";
import { getDailyClose, getTransactionsInRange, latestFxRate, ownCRC } from "@/lib/data";
import { formatCRC } from "@/lib/money";
import { todayCR } from "@/lib/periods";
import { sendToAll } from "@/lib/push";
import { bearerMatches } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Vercel Cron, 02:00 UTC = 20:00 en Costa Rica. */
export async function GET(req: Request) {
  if (!bearerMatches(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const today = todayCR();
  if (await getDailyClose(today)) return NextResponse.json({ skipped: "día ya cerrado" });

  const [txs, rate] = await Promise.all([getTransactionsInRange(today, today), latestFxRate()]);
  const total = txs.reduce((s, t) => s + ownCRC(t, rate), 0);
  const pending = txs.filter((t) => t.status === "pending").length;

  const summary = `${formatCRC(total)} en ${txs.length} ${txs.length === 1 ? "movimiento" : "movimientos"}`;
  const result = await sendToAll({
    title: "¿Cómo te fue hoy? Revisá tus gastos",
    body: pending > 0 ? `${summary} · ${pending} por categorizar` : summary,
    url: "/cierre",
    tag: `cierre-${today}`,
  });

  return NextResponse.json({ today, ...result });
}
