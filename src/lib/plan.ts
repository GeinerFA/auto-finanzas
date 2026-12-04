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
  /** Primera fecha; si existe, el monto se cuenta completo en cada repetición (ver `occurrencesInRange`). */
  startDate: string | null;
};

export type Schedule = Pick<PlannedLike, "frequency" | "weekdaysOnly"> & { startDate: string };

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

/**
 * Días de una quincena en que cae un gasto quincenal anclado al día `anchor`:
 * uno en Q1 y otro 15 días después en Q2 (ajustado al último día del mes).
 */
function quincenalDays(anchor: number, dim: number): [number, number] {
  if (anchor <= 15) return [anchor, Math.min(anchor + 15, dim)];
  return [Math.min(anchor - 15, 15), Math.min(anchor, dim)];
}

/**
 * Fechas en que se repite un gasto planeado dentro de [start, end], nunca antes de su primera fecha.
 * - mensual: el mismo día cada mes (o el último día si el mes es más corto).
 * - quincenal: el mismo día en cada quincena (ej. 5 y 20).
 * - semanal: cada 7 días.
 * - diario: todos los días (o solo L–V).
 */
export function occurrencesInRange(s: Schedule, start: string, end: string): string[] {
  const from = maxDay(start, s.startDate);
  if (end < from) return [];
  const anchor = parseYmd(s.startDate).day;
  const out: string[] = [];

  switch (s.frequency) {
    case "mensual":
    case "quincenal":
      for (const { year, month } of monthsInRange(from, end)) {
        const dim = daysInMonth(year, month);
        const days = s.frequency === "mensual" ? [Math.min(anchor, dim)] : quincenalDays(anchor, dim);
        for (const d of days) {
          const day = ymd(year, month, d);
          if (day >= from && day <= end) out.push(day);
        }
      }
      return out;
    case "semanal": {
      const offset = (7 - ((daysBetweenInclusive(s.startDate, from) - 1) % 7)) % 7;
      for (let d = addDays(from, offset); d <= end; d = addDays(d, 7)) out.push(d);
      return out;
    }
    case "diario":
      for (let d = from; d <= end; d = addDays(d, 1)) {
        const w = weekday(d);
        if (!s.weekdaysOnly || (w !== 0 && w !== 6)) out.push(d);
      }
      return out;
  }
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** "cada lunes", "días 5 y 20", "día 15 de cada mes", "todos los días". */
export function describeSchedule(s: Schedule): string {
  const anchor = parseYmd(s.startDate).day;
  switch (s.frequency) {
    case "mensual":
      return `día ${anchor} de cada mes`;
    case "quincenal": {
      const [a, b] = quincenalDays(anchor, 31);
      return `días ${a} y ${b === 31 ? "último" : b}`;
    }
    case "semanal":
      return `cada ${WEEKDAYS[weekday(s.startDate)]}`;
    case "diario":
      return s.weekdaysOnly ? "de lunes a viernes" : "todos los días";
  }
}

/**
 * Fechas de pago que se pueden marcar como hechas dentro de [start, end]; cada una vale `amountMinor`.
 * Los gastos diarios no se marcan (se registran en el día a día). Registros viejos sin `start_date`:
 * mensual → su `due_day` (o el día 1); quincenal → el inicio de cada quincena; semanal → no se marcan.
 */
export function paymentDueDates(p: PlannedLike, start: string, end: string): string[] {
  if (end < start || p.frequency === "diario") return [];
  if (p.startDate) return occurrencesInRange({ ...p, startDate: p.startDate }, start, end);

  const out: string[] = [];
  for (const { year, month } of monthsInRange(start, end)) {
    const dim = daysInMonth(year, month);
    const days =
      p.frequency === "mensual" ? [Math.min(p.dueDay ?? 1, dim)] : p.frequency === "quincenal" ? [1, 16] : [];
    for (const d of days) {
      const day = ymd(year, month, d);
      if (day >= start && day <= end) out.push(day);
    }
  }
  return out;
}

export type DueStatus = { date: string; expectedMinor: number; paidMinor: number | null };

/**
 * Fechas de pago de un mes con su monto esperado. Lo que un pago quedó corto (o se pasó) se arrastra a la
 * siguiente fecha del mismo mes, para que el total del mes siga siendo el planeado: planeado 15 000 y pagado
 * 10 000 → la siguiente espera 20 000. Nunca espera menos de 0. Una fecha sin pagar no arrastra nada.
 * `monthStart`/`monthEnd` deben cubrir el mes completo para que el arrastre parta del primer pago.
 */
export function scheduleDues(
  p: PlannedLike,
  monthStart: string,
  monthEnd: string,
  paidOf: (date: string) => number | null,
): DueStatus[] {
  let carry = 0;
  return paymentDueDates(p, monthStart, monthEnd).map((date) => {
    const expectedMinor = Math.max(0, p.amountMinor + carry);
    const paidMinor = paidOf(date);
    carry = paidMinor === null ? 0 : expectedMinor - paidMinor;
    return { date, expectedMinor, paidMinor };
  });
}

/** Presupuesto de una fecha: lo pagado si ya se pagó (consume justo eso); si no, lo esperado con arrastre. */
export const dueBudget = (d: DueStatus) => d.paidMinor ?? d.expectedMinor;

/** Monto (céntimos CRC) que corresponde a un gasto planeado en el rango [start, end], ambos inclusive. */
export function amountInRange(p: PlannedLike, start: string, end: string): number {
  if (end < start) return 0;
  const amount = p.amountMinor;
  if (p.startDate) {
    return amount * occurrencesInRange({ ...p, startDate: p.startDate }, start, end).length;
  }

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
