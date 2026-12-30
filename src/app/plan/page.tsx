import Link from "next/link";
import { AnimatedCRC } from "@/components/animated-number";
import { ConfirmButton } from "@/components/confirm-button";
import { Icon } from "@/components/icons";
import { LinkPending } from "@/components/link-pending";
import { ProgressBar } from "@/components/progress-bar";
import { getActivePlanned, getCategories, getLinkableApplePay, getPlannedPayments, incomeForMonth } from "@/lib/data";
import { formatCRC } from "@/lib/money";
import { daysInMonth, formatMonth, makeQuincena, monthKey, todayCR, ymd } from "@/lib/periods";
import { amountInRange, describeSchedule, FREQUENCY_UNIT, scheduleDues } from "@/lib/plan";
import { deactivatePlanned } from "./actions";
import { EditPlannedAmount } from "./edit-amount";
import { IncomeForm, PlannedForm } from "./forms";
import { PaymentChecks } from "./payment-checks";

export const dynamic = "force-dynamic";

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const t = new Date(Date.UTC(y!, m! - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const today = todayCR();
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : monthKey(today);
  const [y, mo] = month.split("-").map(Number) as [number, number];
  const start = ymd(y, mo, 1);
  const end = ymd(y, mo, daysInMonth(y, mo));
  const q1 = makeQuincena(y, mo, 1);
  const q2 = makeQuincena(y, mo, 2);

  const [income, planned, categories, payments, linkable] = await Promise.all([
    incomeForMonth(month),
    getActivePlanned(),
    getCategories(),
    getPlannedPayments(start, end),
    getLinkableApplePay(start, end),
  ]);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const paidByKey = new Map(payments.map((p) => [`${p.plannedExpenseId}|${p.dueDate}`, p]));

  const rows = planned.map((p) => ({
    ...p,
    month: amountInRange(p, start, end),
    q1: amountInRange(p, q1.start, q1.end),
    q2: amountInRange(p, q2.start, q2.end),
    dues: scheduleDues(p, start, end, (date) => paidByKey.get(`${p.id}|${date}`)?.amountMinor ?? null).map((d) => {
      const paid = paidByKey.get(`${p.id}|${d.date}`);
      return {
        date: d.date,
        expectedMinor: d.expectedMinor,
        paid: paid ? { amountMinor: paid.amountMinor, paidOn: paid.paidOn } : null,
      };
    }),
  }));
  const totalPlanned = rows.reduce((s, r) => s + r.month, 0);
  // Pagado = monto real de los pagos marcados; Falta = lo esperado (con arrastre) de las fechas sin marcar.
  const totalPaid = rows.reduce((s, r) => s + r.dues.reduce((a, d) => a + (d.paid?.amountMinor ?? 0), 0), 0);
  const totalPending = rows.reduce(
    (s, r) => s + r.dues.filter((d) => !d.paid).reduce((a, d) => a + d.expectedMinor, 0),
    0,
  );
  const hasChecks = rows.some((r) => r.dues.length > 0);
  const totalQ1 = rows.reduce((s, r) => s + r.q1, 0);
  const totalQ2 = rows.reduce((s, r) => s + r.q2, 0);
  const incomeMinor = income?.amountMinor ?? 0;
  const free = incomeMinor - totalPlanned;

  const byCategory = new Map<number, typeof rows>();
  for (const r of rows) byCategory.set(r.categoryId, [...(byCategory.get(r.categoryId) ?? []), r]);

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <Link href={`/plan?m=${shiftMonth(month, -1)}`} className="btn-ghost relative px-3" aria-label="Mes anterior">
          <LinkPending />
          <Icon name="chevronLeft" />
        </Link>
        <h1 className="text-xl font-bold capitalize">Plan · {formatMonth(month)}</h1>
        <Link href={`/plan?m=${shiftMonth(month, 1)}`} className="btn-ghost relative px-3" aria-label="Mes siguiente">
          <LinkPending />
          <Icon name="chevronRight" />
        </Link>
      </header>

      <section className="card space-y-3">
        <IncomeForm key={month} month={month} current={income ? String(income.amountMinor / 100) : ""} />
        {income && income.fromMonth !== month && (
          <p className="text-xs text-muted">Heredado de {formatMonth(income.fromMonth)}. Guardalo para fijarlo en este mes.</p>
        )}
        <dl className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
          <div>
            <dt className="label">Ingreso</dt>
            <dd className="font-semibold">
              <AnimatedCRC value={incomeMinor} />
            </dd>
          </div>
          <div>
            <dt className="label">Planeado</dt>
            <dd className="font-semibold">
              <AnimatedCRC value={totalPlanned} />
            </dd>
          </div>
          <div>
            <dt className="label">{free >= 0 ? "Libre" : "Faltante"}</dt>
            <dd className={`font-bold transition-colors ${free >= 0 ? "text-good" : "text-bad"}`}>
              <AnimatedCRC value={Math.abs(free)} />
            </dd>
          </div>
        </dl>
        {incomeMinor > 0 && <ProgressBar value={totalPlanned} max={incomeMinor} />}
        <p className="text-center text-xs text-muted">
          Q1 ({q1.label}): {formatCRC(totalQ1)} · Q2 ({q2.label}): {formatCRC(totalQ2)}
        </p>
        {hasChecks && (
          <p className="text-center text-sm">
            <span className="text-good">Pagado {formatCRC(totalPaid)}</span>
            <span className="text-muted"> · </span>
            <span className={totalPending > 0 ? "text-warn" : "text-muted"}>Falta {formatCRC(totalPending)}</span>
          </p>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Gastos planeados</h2>
        {rows.length === 0 && <p className="text-sm text-muted">Todavía no hay gastos planeados. Agregá el primero abajo.</p>}
        {[...byCategory.entries()].map(([catId, items]) => {
          const cat = catById.get(catId);
          return (
            <div key={catId}>
              <p className="mb-1 text-sm font-medium">
                {cat?.name ?? "Sin categoría"}
                <span className="ml-1 text-muted">· {formatCRC(items.reduce((s, r) => s + r.month, 0))}/mes</span>
              </p>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {items.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-line/30">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{r.name}</p>
                      <p className="text-xs text-muted">
                        {formatCRC(r.amountMinor)} {FREQUENCY_UNIT[r.frequency]}
                        {r.startDate
                          ? ` · ${describeSchedule({ ...r, startDate: r.startDate })}`
                          : `${r.dueDay ? ` · día ${r.dueDay}` : ""}${r.weekdaysOnly ? " · L–V" : ""}`}
                      </p>
                      <PaymentChecks
                        plannedId={r.id}
                        name={r.name}
                        amountMinor={r.amountMinor}
                        dues={r.dues}
                        today={today}
                        linkable={linkable}
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-medium whitespace-nowrap">{formatCRC(r.month)}</span>
                      <EditPlannedAmount
                        plannedId={r.id}
                        name={r.name}
                        amountMinor={r.amountMinor}
                        unit={FREQUENCY_UNIT[r.frequency]}
                      />
                      <ConfirmButton
                        action={deactivatePlanned}
                        fields={{ id: r.id }}
                        title={`¿Quitar ${r.name}?`}
                        message="Deja de contar en el plan de todos los meses. Los gastos ya registrados se conservan."
                        confirmLabel="Quitar"
                        className="btn size-8 min-h-0 px-0 text-muted hover:bg-bad/10 hover:text-bad"
                        ariaLabel={`Quitar ${r.name}`}
                      >
                        <Icon name="x" className="size-4" />
                      </ConfirmButton>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Agregar gasto planeado</h2>
        <PlannedForm categories={categories.map((c) => ({ id: c.id, name: c.name }))} today={today} />
      </section>
    </div>
  );
}
