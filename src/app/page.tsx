import Link from "next/link";
import { getCategories, getDailyClose, getTransactionsInRange, latestFxRate, quincenaBudget, txCRC } from "@/lib/data";
import { formatCRC } from "@/lib/money";
import { daysBetweenInclusive, quincenaOf, todayCR } from "@/lib/periods";
import { PushSetup } from "@/components/push-setup";
import { logout } from "./login/actions";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const today = todayCR();
  const q = quincenaOf(today);
  const [txs, categories, budget, rate, close] = await Promise.all([
    getTransactionsInRange(q.start, q.end),
    getCategories(),
    quincenaBudget(q),
    latestFxRate(),
    getDailyClose(today),
  ]);

  const spentByCat = new Map<number | null, number>();
  for (const t of txs) spentByCat.set(t.categoryId, (spentByCat.get(t.categoryId) ?? 0) + txCRC(t, rate));
  const spent = txs.reduce((s, t) => s + txCRC(t, rate), 0);
  const totalBudget = [...budget.values()].reduce((s, b) => s + b.amountMinor, 0);
  const todayTotal = txs.filter((t) => t.localDate === today).reduce((s, t) => s + txCRC(t, rate), 0);
  const pending = txs.filter((t) => t.status === "pending").length;
  const daysLeft = daysBetweenInclusive(today, q.end);
  const remaining = totalBudget - spent;

  const rows = categories
    .map((c) => ({ ...c, spent: spentByCat.get(c.id) ?? 0, budget: budget.get(c.id)?.amountMinor ?? 0 }))
    .filter((r) => r.spent > 0 || r.budget > 0)
    .sort((a, b) => b.budget - a.budget || b.spent - a.spent);
  const uncategorized = spentByCat.get(null) ?? 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted">Quincena {q.label}</p>
          <h1 className="text-xl font-bold">Auto Finanzas</h1>
        </div>
        <form action={logout}>
          <button className="text-sm text-muted">Salir</button>
        </form>
      </header>

      <section className="card space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <p className="label">Gastado</p>
            <p className="text-3xl font-bold">{formatCRC(spent)}</p>
            {totalBudget > 0 && <p className="text-sm text-muted">de {formatCRC(totalBudget)}</p>}
          </div>
          {totalBudget > 0 && (
            <div className="text-right">
              <p className="label">{remaining >= 0 ? "Disponible" : "Excedido"}</p>
              <p className={`text-xl font-semibold ${remaining >= 0 ? "text-good" : "text-bad"}`}>
                {formatCRC(Math.abs(remaining))}
              </p>
              {remaining > 0 && (
                <p className="text-xs text-muted">≈ {formatCRC(Math.floor(remaining / daysLeft))}/día · {daysLeft} días</p>
              )}
            </div>
          )}
        </div>
        {totalBudget > 0 && <Bar value={spent} max={totalBudget} />}
      </section>

      <Link href="/cierre" className="card flex items-center justify-between">
        <div>
          <p className="font-medium">Hoy: {formatCRC(todayTotal)}</p>
          <p className="text-sm text-muted">
            {close ? "Día cerrado ✓" : pending > 0 ? `${pending} pendiente(s) por categorizar` : "Cierre pendiente"}
          </p>
        </div>
        <span className="text-brand">Ir al cierre ›</span>
      </Link>

      <section className="card space-y-3">
        <h2 className="font-semibold">Por categoría</h2>
        {rows.length === 0 && (
          <p className="text-sm text-muted">
            Sin presupuesto ni gastos todavía. Armá tu <Link href="/plan" className="text-brand">plan</Link>.
          </p>
        )}
        {rows.map((r) => (
          <div key={r.id}>
            <div className="mb-1 flex justify-between text-sm">
              <span>
                {r.emoji} {r.name}
              </span>
              <span className="text-muted">
                {formatCRC(r.spent)}
                {r.budget > 0 && ` / ${formatCRC(r.budget)}`}
              </span>
            </div>
            {r.budget > 0 && <Bar value={r.spent} max={r.budget} />}
          </div>
        ))}
        {uncategorized > 0 && (
          <p className="text-sm text-muted">⏳ Sin categoría: {formatCRC(uncategorized)}</p>
        )}
      </section>

      <PushSetup vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
    </div>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const color = value >= max ? "bg-bad" : value >= max * 0.8 ? "bg-warn" : "bg-brand";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
