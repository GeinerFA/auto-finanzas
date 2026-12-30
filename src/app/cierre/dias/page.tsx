import Link from "next/link";
import { AnimatedCRC } from "@/components/animated-number";
import { Icon } from "@/components/icons";
import { LinkPending } from "@/components/link-pending";
import { getDaySummaries, getUnclosedDays } from "@/lib/data";
import { daysInMonth, formatDayLong, formatMonth, monthKey, parseYmd, todayCR, weekday, ymd } from "@/lib/periods";

export const dynamic = "force-dynamic";

const WEEK = ["L", "K", "M", "J", "V", "S", "D"];

const compact = new Intl.NumberFormat("es-CR", { notation: "compact", maximumFractionDigits: 1 });

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const t = new Date(Date.UTC(y!, m! - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function DiasPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { m } = await searchParams;
  const today = todayCR();
  const thisMonth = monthKey(today);
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && m <= thisMonth ? m : thisMonth;
  const [y, mo] = month.split("-").map(Number) as [number, number];
  const last = daysInMonth(y, mo);
  const start = ymd(y, mo, 1);
  const end = ymd(y, mo, last);

  const [summaries, unclosed] = await Promise.all([getDaySummaries(start, end), getUnclosedDays(today)]);

  const days = Array.from({ length: last }, (_, i) => ymd(y, mo, i + 1));
  const lead = (weekday(start) + 6) % 7; // lunes = 0
  const monthTotal = [...summaries.values()].reduce((s, d) => s + d.totalMinor, 0);
  const withMovements = days.filter((d) => d <= today && (summaries.get(d)?.count ?? 0) > 0);
  const closedCount = days.filter((d) => summaries.get(d)?.closed).length;
  const unclosedHere = withMovements.filter((d) => !summaries.get(d)?.closed && d < today).length;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <Link href={`/cierre/dias?m=${shiftMonth(month, -1)}`} className="btn-ghost relative px-3" aria-label="Mes anterior">
          <LinkPending />
          <Icon name="chevronLeft" />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-bold">Cierres</h1>
          <p className="text-sm text-muted capitalize">{formatMonth(month)}</p>
        </div>
        {month < thisMonth ? (
          <Link href={`/cierre/dias?m=${shiftMonth(month, 1)}`} className="btn-ghost relative px-3" aria-label="Mes siguiente">
            <LinkPending />
            <Icon name="chevronRight" />
          </Link>
        ) : (
          <span className="w-11" />
        )}
      </header>

      <section className="card grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="label">Gastado</p>
          <AnimatedCRC value={monthTotal} className="block font-semibold" />
        </div>
        <div>
          <p className="label">Cerrados</p>
          <p className="font-semibold">{closedCount}</p>
        </div>
        <div>
          <p className="label">Sin cerrar</p>
          <p className={`font-semibold ${unclosedHere > 0 ? "text-warn" : "text-good"}`}>{unclosedHere}</p>
        </div>
      </section>

      <section className="card">
        <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted">
          {WEEK.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: lead }, (_, i) => (
            <span key={`lead-${i}`} />
          ))}
          {days.map((d) => {
            const s = summaries.get(d);
            const future = d > today;
            const isToday = d === today;
            const hasTx = (s?.count ?? 0) > 0;
            const state = s?.closed ? "closed" : hasTx && !isToday ? "open" : "none";
            const cls =
              state === "closed"
                ? "border-good/40 bg-good/10"
                : state === "open"
                  ? "border-warn/50 bg-warn/10"
                  : "border-line";
            const content = (
              <>
                <span className={`text-sm ${isToday ? "font-bold text-brand" : "font-medium"}`}>{parseYmd(d).day}</span>
                <span className="h-3.5 text-[10px] leading-3.5 text-muted">
                  {hasTx ? compact.format(Math.round((s?.totalMinor ?? 0) / 100)) : ""}
                </span>
                <span
                  className={`absolute top-1 right-1 size-1.5 rounded-full ${
                    state === "closed" ? "bg-good" : state === "open" ? "bg-warn" : "bg-transparent"
                  }`}
                />
              </>
            );
            const base = `relative flex aspect-square flex-col items-center justify-center rounded-xl border ${cls} ${
              isToday ? "ring-2 ring-brand/60" : ""
            }`;
            return future ? (
              <span key={d} className={`${base} opacity-35`}>
                {content}
              </span>
            ) : (
              <Link
                key={d}
                href={`/cierre?d=${d}`}
                aria-label={`${formatDayLong(d)}: ${s?.closed ? "cerrado" : hasTx ? "sin cerrar" : "sin movimientos"}`}
                className={`${base} transition hover:border-brand/60 active:scale-95`}
              >
                {content}
              </Link>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-good" /> Cerrado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-warn" /> Sin cerrar
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full border border-line" /> Sin movimientos
          </span>
        </div>
      </section>

      {unclosed.length > 0 && (
        <section className="card space-y-2 border-warn/50">
          <h2 className="font-semibold">Días por cerrar ({unclosed.length})</h2>
          <p className="text-xs text-muted">Días anteriores con movimientos que no cerraste. Tocá uno para revisarlo y cerrarlo.</p>
          <ul className="divide-y divide-line">
            {unclosed.map((d) => (
              <li key={d}>
                <Link
                  href={`/cierre?d=${d}`}
                  className="group flex items-center justify-between py-2.5 text-sm capitalize transition-colors hover:text-brand"
                >
                  {formatDayLong(d)}
                  <span className="flex items-center gap-1 text-xs font-medium text-warn normal-case">
                    Cerrar
                    <Icon name="chevronRight" className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {unclosed.length === 0 && withMovements.length > 0 && (
        <p className="text-center text-sm text-good">Todos los días anteriores están cerrados.</p>
      )}
    </div>
  );
}
