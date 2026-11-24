"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { addDays, daysInMonth, formatDayLong, formatMonth, parseYmd, weekday, ymd } from "@/lib/periods";
import { describeSchedule, occurrencesInRange, type Schedule } from "@/lib/plan";

const WEEK_HEADER = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

function shiftMonth(month: string, n: number): string {
  const { year, month: m } = parseYmd(`${month}-01`);
  const t = new Date(Date.UTC(year, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Selector de fecha con calendario desplegable. Guarda el valor en un input oculto (`name`, "YYYY-MM-DD").
 * Si recibe `repeat`, marca también las fechas en que se repite a partir de la elegida.
 */
export function DatePicker({
  name,
  today,
  defaultValue = today,
  label = "Fecha",
  repeat,
  defaultOpen = false,
}: {
  name: string;
  /** Hoy en Costa Rica (lo calcula el servidor). */
  today: string;
  defaultValue?: string;
  label?: string;
  repeat?: Omit<Schedule, "startDate">;
  defaultOpen?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(defaultOpen);
  const [view, setView] = useState(defaultValue.slice(0, 7));

  const { year, month } = parseYmd(`${view}-01`);
  const dim = daysInMonth(year, month);
  const first = ymd(year, month, 1);
  const last = ymd(year, month, dim);
  const lead = (weekday(first) + 6) % 7; // semana empieza en lunes

  const schedule = repeat ? { ...repeat, startDate: value } : null;
  const repeats = new Set(schedule ? occurrencesInRange(schedule, first, last) : []);

  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: dim }, (_, i) => addDays(first, i)),
  ];

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="field flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="min-w-0">
          <span className="block text-xs text-muted">{label}</span>
          <span className="block truncate capitalize">{formatDayLong(value)}</span>
        </span>
        <Icon
          name="calendar"
          className={`size-5 shrink-0 transition-colors ${open ? "text-brand" : "text-muted"}`}
        />
      </button>

      {open && (
        <div className="animate-fade-up rounded-xl border border-line p-3">
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              className="btn-ghost size-9 min-h-0 px-0"
              aria-label="Mes anterior"
              onClick={() => setView((v) => shiftMonth(v, -1))}
            >
              <Icon name="chevronLeft" className="size-4" />
            </button>
            <p className="text-sm font-semibold capitalize">{formatMonth(view)}</p>
            <button
              type="button"
              className="btn-ghost size-9 min-h-0 px-0"
              aria-label="Mes siguiente"
              onClick={() => setView((v) => shiftMonth(v, 1))}
            >
              <Icon name="chevronRight" className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEK_HEADER.map((d) => (
              <span key={d} className="pb-1 text-[11px] font-medium text-muted">
                {d}
              </span>
            ))}
            {cells.map((day, i) => {
              if (!day) return <span key={`e${i}`} />;
              const selected = day === value;
              const repeated = !selected && repeats.has(day);
              const isToday = day === today;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setValue(day)}
                  aria-pressed={selected}
                  aria-label={`${formatDayLong(day)}${repeated ? " (se repite)" : ""}`}
                  className={`aspect-square rounded-lg text-sm transition-colors ${
                    selected
                      ? "animate-pop bg-brand font-semibold text-brand-ink"
                      : repeated
                        ? "bg-brand/15 font-medium text-brand hover:bg-brand/25"
                        : "hover:bg-line/60"
                  } ${isToday && !selected ? "ring-1 ring-brand/60 ring-inset" : ""}`}
                >
                  {parseYmd(day).day}
                </button>
              );
            })}
          </div>

          {schedule && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-xs text-muted">
              <span className="flex items-center gap-1">
                <span className="inline-block size-3 rounded bg-brand" /> Primera vez
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block size-3 rounded bg-brand/15" /> Se repite
              </span>
              <span className="ml-auto">
                {repeats.size} {repeats.size === 1 ? "vez" : "veces"} este mes
              </span>
            </div>
          )}
        </div>
      )}

      {schedule && (
        <p className="text-xs text-muted">
          Se repite {describeSchedule(schedule)}, a partir de esta fecha.
        </p>
      )}
    </div>
  );
}
