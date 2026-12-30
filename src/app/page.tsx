import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { AnimatedCRC } from "@/components/animated-number";
import { Icon } from "@/components/icons";
import { LinkPending } from "@/components/link-pending";
import { ProgressBar } from "@/components/progress-bar";
import { PushSetup } from "@/components/push-setup";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  getCategories,
  getDailyClose,
  getTransactionsInRange,
  getUnclosedDays,
  latestFxRate,
  quincenaBudget,
  ownCRC,
} from "@/lib/data";
import { formatCRC, formatMoney, METHOD_LABELS } from "@/lib/money";
import { daysBetweenInclusive, formatMonth, makeQuincena, monthKey, parseYmd, quincenaOf, todayCR } from "@/lib/periods";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { logout } from "./login/actions";

export const dynamic = "force-dynamic";

type View = "quincena" | "mes";

/** Presupuesto del mes = suma por categoría de las dos quincenas (respeta ajustes manuales y arrastre). */
async function monthBudget(year: number, month: number) {
  const [q1, q2] = await Promise.all([
    quincenaBudget(makeQuincena(year, month, 1)),
    quincenaBudget(makeQuincena(year, month, 2)),
  ]);
  const out = new Map<number, { amountMinor: number }>();
  for (const m of [q1, q2]) {
    for (const [cat, b] of m) out.set(cat, { amountMinor: (out.get(cat)?.amountMinor ?? 0) + b.amountMinor });
  }
  return out;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams;
  const view: View = v === "quincena" ? "quincena" : "mes";
  const today = todayCR();
  const q = quincenaOf(today);
  // Período que se muestra: la quincena actual o el mes completo.
  const period =
    view === "mes"
      ? { start: makeQuincena(q.year, q.month, 1).start, end: makeQuincena(q.year, q.month, 2).end }
      : { start: q.start, end: q.end };
  const periodLabel = view === "mes" ? formatMonth(monthKey(today)) : `Quincena ${q.label}`;
  const [txs, categories, budget, rate, close, jar, unclosed] = await Promise.all([
    getTransactionsInRange(period.start, period.end),
    getCategories(),
    view === "mes" ? monthBudget(q.year, q.month) : quincenaBudget(q),
    latestFxRate(),
    getDailyClose(today),
    cookies(),
    getUnclosedDays(today),
  ]);

  const spentByCat = new Map<number | null, number>();
  for (const t of txs) spentByCat.set(t.categoryId, (spentByCat.get(t.categoryId) ?? 0) + ownCRC(t, rate));
  const spent = txs.reduce((s, t) => s + ownCRC(t, rate), 0);
  const totalBudget = [...budget.values()].reduce((s, b) => s + b.amountMinor, 0);
  const todayTotal = txs.filter((t) => t.localDate === today).reduce((s, t) => s + ownCRC(t, rate), 0);
  const pending = txs.filter((t) => t.status === "pending").length;
  const daysLeft = daysBetweenInclusive(today, period.end);
  const remaining = totalBudget - spent;

  const rows = categories
    .map((c) => ({
      ...c,
      spent: spentByCat.get(c.id) ?? 0,
      budget: budget.get(c.id)?.amountMinor ?? 0,
      txs: txs.filter((t) => t.categoryId === c.id),
    }))
    .filter((r) => r.spent > 0 || r.budget > 0)
    .sort((a, b) => b.budget - a.budget || b.spent - a.spent);
  const uncategorized = spentByCat.get(null) ?? 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Image src="/logo.svg" alt="" width={40} height={40} priority unoptimized className="size-10 shrink-0 rounded-xl" />
          <div className="min-w-0">
            <p className="truncate text-sm text-muted first-letter:uppercase">{periodLabel}</p>
            <h1 className="text-xl font-bold">Auto Finanzas</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle initial={parseTheme(jar.get(THEME_COOKIE)?.value)} />
          <form action={logout}>
            <button className="btn-ghost size-10 min-h-0 px-0" aria-label="Salir" title="Salir">
              <Icon name="logout" className="size-4" />
            </button>
          </form>
        </div>
      </header>

      <nav aria-label="Período" className="flex rounded-xl border border-line bg-card p-1 text-sm font-medium">
        {(
          [
            ["mes", "Mes", "/"],
            ["quincena", "Quincena", "/?v=quincena"],
          ] as const
        ).map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={view === key ? "page" : undefined}
            className={`relative flex-1 rounded-lg py-1.5 text-center transition-colors ${
              view === key ? "bg-brand/15 text-brand" : "text-muted hover:text-ink"
            }`}
          >
            <LinkPending />
            {label}
          </Link>
        ))}
      </nav>

      <section className="card space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="label">Gastado</p>
            <AnimatedCRC value={spent} className="block text-3xl font-bold" />
            {totalBudget > 0 && <p className="text-sm text-muted">de {formatCRC(totalBudget)}</p>}
          </div>
          {totalBudget > 0 && (
            <div className="text-right">
              <p className="label">{remaining >= 0 ? "Disponible" : "Excedido"}</p>
              <AnimatedCRC
                value={Math.abs(remaining)}
                className={`block text-xl font-semibold ${remaining >= 0 ? "text-good" : "text-bad"}`}
              />
              {remaining > 0 && (
                <p className="text-xs text-muted">
                  ≈ {formatCRC(Math.floor(remaining / daysLeft))}/día · {daysLeft} {daysLeft === 1 ? "día" : "días"}
                </p>
              )}
            </div>
          )}
        </div>
        {totalBudget > 0 && <ProgressBar value={spent} max={totalBudget} />}
      </section>

      <Link href="/cierre" className="card-link group flex items-center justify-between">
        <div>
          <p className="font-medium">
            Hoy: <AnimatedCRC value={todayTotal} />
          </p>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <span
              className={`inline-block size-2 rounded-full ${close ? "bg-good" : pending > 0 ? "animate-pulse bg-warn" : "bg-muted"}`}
            />
            {close ? "Día cerrado" : pending > 0 ? `${pending} pendiente(s) por categorizar` : "Cierre pendiente"}
          </p>
          {unclosed.length > 0 && (
            <p className="mt-0.5 text-xs font-medium text-warn">
              {unclosed.length === 1 ? "1 día anterior sin cerrar" : `${unclosed.length} días anteriores sin cerrar`}
            </p>
          )}
        </div>
        <span className="flex items-center gap-1 text-sm font-medium text-brand">
          Ir al cierre
          <Icon name="chevronRight" className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </Link>

      <section className="card">
        <h2 className="mb-2 font-semibold">Por categoría</h2>
        {rows.length === 0 && (
          <p className="text-sm text-muted">
            Sin presupuesto ni gastos todavía. Armá tu{" "}
            <Link href="/plan" className="text-brand underline-offset-2 hover:underline">
              plan
            </Link>
            .
          </p>
        )}
        <div className="divide-y divide-line">
          {rows.map((r) => (
            <details key={r.id} className="acc group/acc">
              <summary className="-mx-2 rounded-xl px-2 py-2.5 transition-colors hover:bg-line/40">
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Icon name="chevronRight" className="chev size-3.5 text-muted" strokeWidth={2.4} />
                    {r.name}
                    {r.budget > 0 && r.spent >= r.budget * 0.8 && (
                      <span
                        className={`rounded-full px-1.5 text-[10px] font-semibold uppercase ${
                          r.spent >= r.budget ? "bg-bad/15 text-bad" : "bg-warn/15 text-warn"
                        }`}
                      >
                        {r.spent >= r.budget ? "100 %" : "80 %"}
                      </span>
                    )}
                  </span>
                  <span className="text-muted">
                    {formatCRC(r.spent)}
                    {r.budget > 0 && ` / ${formatCRC(r.budget)}`}
                  </span>
                </div>
                {r.budget > 0 && <ProgressBar value={r.spent} max={r.budget} />}
              </summary>
              <div className="pb-3 pl-5">
                {r.txs.length === 0 ? (
                  <p className="text-xs text-muted">Sin movimientos {view === "mes" ? "este mes" : "esta quincena"}.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {r.txs.slice(0, 8).map((t) => (
                      <li key={t.id} className="flex justify-between gap-2 text-xs">
                        <span className="min-w-0 truncate text-muted">
                          {parseYmd(t.localDate).day}/{parseYmd(t.localDate).month} · {METHOD_LABELS[t.method]}
                          {t.merchant ? ` · ${t.merchant}` : ""}
                          {t.note ? ` · ${t.note}` : ""}
                        </span>
                        <span className="font-medium whitespace-nowrap">{formatMoney(t.amountMinor, t.currency)}</span>
                      </li>
                    ))}
                    {r.txs.length > 8 && <li className="text-xs text-muted">y {r.txs.length - 8} más…</li>}
                  </ul>
                )}
              </div>
            </details>
          ))}
        </div>
        {uncategorized > 0 && (
          <p className="mt-2 text-sm text-muted">Sin categoría: {formatCRC(uncategorized)}</p>
        )}
      </section>

      <PushSetup vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
    </div>
  );
}
