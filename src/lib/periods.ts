/**
 * Fechas en America/Costa_Rica (UTC−6 fijo, sin horario de verano).
 * Los días se representan como strings "YYYY-MM-DD".
 */
export const TZ = "America/Costa_Rica";
const OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

export type Quincena = {
  key: string; // "2026-11-Q2"
  half: 1 | 2;
  year: number;
  month: number; // 1–12
  start: string;
  end: string;
  label: string; // "16–30 nov 2026"
};

const pad = (n: number) => String(n).padStart(2, "0");

export function ymd(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function parseYmd(s: string): { year: number; month: number; day: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { year: y!, month: m!, day: d! };
}

export function isYmd(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { year, month, day } = parseYmd(s);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** Día CR para un instante dado. */
export function toCRDate(instant: Date): string {
  const cr = new Date(instant.getTime() - OFFSET_MS);
  return ymd(cr.getUTCFullYear(), cr.getUTCMonth() + 1, cr.getUTCDate());
}

export function todayCR(): string {
  return toCRDate(new Date());
}

/** Inicio (inclusive) y fin (exclusivo) del día CR, en UTC. */
export function crDayBounds(day: string): { start: Date; end: Date } {
  const { year, month, day: d } = parseYmd(day);
  const start = new Date(Date.UTC(year, month - 1, d) + OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Momento con que se registra un gasto del día `localDate`: ahora si es hoy; si no, el mediodía CR de ese día. */
export function occurredAtForDay(localDate: string): Date {
  return localDate === todayCR() ? new Date() : new Date(crDayBounds(localDate).start.getTime() + 12 * 3600e3);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDays(day: string, n: number): string {
  const { year, month, day: d } = parseYmd(day);
  const t = new Date(Date.UTC(year, month - 1, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Días entre a y b, ambos inclusive (0 si b < a). */
export function daysBetweenInclusive(a: string, b: string): number {
  const pa = parseYmd(a);
  const pb = parseYmd(b);
  const diff = Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day);
  return Math.max(0, Math.round(diff / DAY_MS) + 1);
}

/** 0 = domingo … 6 = sábado */
export function weekday(day: string): number {
  const { year, month, day: d } = parseYmd(day);
  return new Date(Date.UTC(year, month - 1, d)).getUTCDay();
}

export const maxDay = (a: string, b: string) => (a > b ? a : b);
export const minDay = (a: string, b: string) => (a < b ? a : b);

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function monthKey(day: string): string {
  return day.slice(0, 7);
}

export function quincenaOf(day: string): Quincena {
  const { year, month, day: d } = parseYmd(day);
  return makeQuincena(year, month, d <= 15 ? 1 : 2);
}

export function makeQuincena(year: number, month: number, half: 1 | 2): Quincena {
  const startDay = half === 1 ? 1 : 16;
  const endDay = half === 1 ? 15 : daysInMonth(year, month);
  return {
    key: `${year}-${pad(month)}-Q${half}`,
    half,
    year,
    month,
    start: ymd(year, month, startDay),
    end: ymd(year, month, endDay),
    label: `${startDay}–${endDay} ${MONTHS[month - 1]} ${year}`,
  };
}

export function parseQuincenaKey(key: string): Quincena | null {
  const m = /^(\d{4})-(\d{2})-Q([12])$/.exec(key);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return makeQuincena(Number(m[1]), month, Number(m[3]) as 1 | 2);
}

export function previousQuincena(q: Quincena): Quincena {
  if (q.half === 2) return makeQuincena(q.year, q.month, 1);
  return q.month === 1 ? makeQuincena(q.year - 1, 12, 2) : makeQuincena(q.year, q.month - 1, 2);
}

export function nextQuincena(q: Quincena): Quincena {
  if (q.half === 1) return makeQuincena(q.year, q.month, 2);
  return q.month === 12 ? makeQuincena(q.year + 1, 1, 1) : makeQuincena(q.year, q.month + 1, 1);
}

export function formatDayLong(day: string): string {
  const { year, month, day: d } = parseYmd(day);
  return new Intl.DateTimeFormat("es-CR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, d)));
}

export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y!, m! - 1, 1)),
  );
}

export function formatTimeCR(instant: Date): string {
  return new Intl.DateTimeFormat("es-CR", { hour: "numeric", minute: "2-digit", timeZone: TZ }).format(instant);
}
