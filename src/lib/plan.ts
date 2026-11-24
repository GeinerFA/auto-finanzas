import type { Frequency } from "@/db/schema";
import {
  addDays,
  daysBetweenInclusive,
  daysInMonth,
  makeQuincena,
  maxDay,
  minDay,
  parseYmd,
  weekday,
  ymd,
} from "./periods";

export type PlannedLike = {
  amountMinor: number;
  frequency: Frequency;
  dueDay: number | null;
  weekdaysOnly: boolean;
};

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  mensual: "Mensual",
  quincenal: "Quincenal",
  semanal: "Semanal",
  diario: "Diario",
};

export const FREQUENCY_UNIT: Record<Frequency, string> = {
  mensual: "por mes",
  quincenal: "por quincena",
  semanal: "por semana",
  diario: "por día",
};

/** Meses (año, mes) que toca el rango [start, end]. */
function monthsInRange(start: string, end: string): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  let { year, month } = parseYmd(start);
  const last = parseYmd(end);
  while (year < last.year || (year === last.year && month <= last.month)) {
    out.push({ year, month });
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
  }
  return out;
}

function overlapDays(aStart: string, aEnd: string, bStart: string, bEnd: string): number {
  return daysBetweenInclusive(maxDay(aStart, bStart), minDay(aEnd, bEnd));
}

/** Monto (céntimos CRC) que corresponde a un gasto planeado en el rango [start, end], ambos inclusive. */
export function amountInRange(p: PlannedLike, start: string, end: string): number {
  if (end < start) return 0;
  const amount = p.amountMinor;

  switch (p.frequency) {
    case "mensual": {
      let total = 0;
      for (const { year, month } of monthsInRange(start, end)) {
        const dim = daysInMonth(year, month);
        if (p.dueDay) {
          const due = ymd(year, month, Math.min(p.dueDay, dim));
          if (due >= start && due <= end) total += amount;
        } else {
          const days = overlapDays(start, end, ymd(year, month, 1), ymd(year, month, dim));
          total += Math.round((amount * days) / dim);
        }
      }
      return total;
    }
    case "quincenal": {
      let total = 0;
      for (const { year, month } of monthsInRange(start, end)) {
        for (const half of [1, 2] as const) {
          const q = makeQuincena(year, month, half);
          const days = overlapDays(start, end, q.start, q.end);
          if (days > 0) total += Math.round((amount * days) / daysBetweenInclusive(q.start, q.end));
        }
      }
      return total;
    }
    case "semanal":
      return Math.round((amount * daysBetweenInclusive(start, end)) / 7);
    case "diario": {
      if (!p.weekdaysOnly) return amount * daysBetweenInclusive(start, end);
      let count = 0;
      for (let d = start; d <= end; d = addDays(d, 1)) {
        const w = weekday(d);
        if (w !== 0 && w !== 6) count++;
      }
      return amount * count;
    }
  }
}
