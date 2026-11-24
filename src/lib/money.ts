import type { Currency, PaymentMethod } from "@/db/schema";

/**
 * Montos como enteros en la unidad mínima (céntimos). Nunca floats.
 * El tipo de cambio viaja como string decimal ("512.35") y se opera con BigInt.
 */

const crcFmt = new Intl.NumberFormat("es-CR", {
  style: "currency",
  currency: "CRC",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const usdFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** ₡12 500 */
export function formatCRC(minor: number): string {
  return crcFmt.format(Math.round(minor / 100));
}

/** $25.00 */
export function formatUSD(minor: number): string {
  return usdFmt.format(minor / 100);
}

export function formatMoney(minor: number, currency: Currency): string {
  return currency === "USD" ? formatUSD(minor) : formatCRC(minor);
}

/**
 * "12500", "12 500", "12.500,50", "25.99", "₡1,250" → céntimos.
 * Regla: el último separador seguido de 1–2 dígitos es decimal; el resto son miles.
 */
export function parseAmountToMinor(input: string): number | null {
  const s = input.replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return null;
  const m = /^(.*?)[.,](\d{1,2})$/.exec(s);
  const intPart = (m ? m[1]! : s).replace(/[.,]/g, "") || "0";
  const decPart = m ? m[2]!.padEnd(2, "0") : "00";
  const value = Number(intPart) * 100 + Number(decPart);
  return Number.isSafeInteger(value) ? value : null;
}

/** Normaliza un tipo de cambio ("512,35" → "512.35"); null si no es válido. */
export function normalizeRate(input: string): string | null {
  const s = input.trim().replace(",", ".");
  return /^\d{1,6}(\.\d{1,4})?$/.test(s) && Number(s) > 0 ? s : null;
}

const RATE_SCALE = 10_000n;

/** "512.35" → 5123500n (×10 000) */
function rateToScaled(rate: string): bigint {
  const [i = "0", d = ""] = rate.trim().split(".");
  return BigInt(i) * RATE_SCALE + BigInt((d + "0000").slice(0, 4));
}

/** Convierte a céntimos de colón, redondeando al céntimo. */
export function toCRCMinor(amountMinor: number, currency: Currency, fxRate: string | null): number {
  if (currency === "CRC") return amountMinor;
  if (!fxRate) throw new Error("Falta tipo de cambio para convertir USD");
  const product = BigInt(amountMinor) * rateToScaled(fxRate);
  return Number((product + RATE_SCALE / 2n) / RATE_SCALE);
}

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  apple_pay: "Apple Pay",
  efectivo: "Efectivo",
  sinpe: "SINPE Móvil",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export const METHOD_EMOJI: Record<PaymentMethod, string> = {
  apple_pay: "📱",
  efectivo: "💵",
  sinpe: "📲",
  tarjeta: "💳",
  transferencia: "🏦",
};
