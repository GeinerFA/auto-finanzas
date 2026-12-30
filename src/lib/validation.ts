import { z } from "zod";
import { currencyEnum, frequencyEnum, methodEnum } from "@/db/schema";
import { normalizeRate, parseAmountToMinor } from "./money";
import { isYmd } from "./periods";

/** Monto escrito por el usuario → céntimos (> 0). */
export const amountField = z
  .string()
  .trim()
  .min(1, "Ingresá un monto")
  .transform((s, ctx) => {
    const v = parseAmountToMinor(s);
    if (v === null || v <= 0) {
      ctx.addIssue({ code: "custom", message: "Monto inválido" });
      return z.NEVER;
    }
    return v;
  });

/** Igual que amountField pero permite 0. */
export const amountOrZeroField = z
  .string()
  .trim()
  .min(1, "Ingresá un monto")
  .transform((s, ctx) => {
    const v = parseAmountToMinor(s);
    if (v === null || v < 0) {
      ctx.addIssue({ code: "custom", message: "Monto inválido" });
      return z.NEVER;
    }
    return v;
  });

export const rateField = z
  .string()
  .trim()
  .transform((s, ctx) => {
    const v = normalizeRate(s);
    if (!v) {
      ctx.addIssue({ code: "custom", message: "Tipo de cambio inválido" });
      return z.NEVER;
    }
    return v;
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => (s ? s : null));

export const dayField = z.string().refine(isYmd, "Fecha inválida");
export const currencyField = z.enum(currencyEnum.enumValues);
export const methodField = z.enum(methodEnum.enumValues);
export const categoryIdField = z.coerce.number().int().positive();

export const newExpenseSchema = z.object({
  amount: amountField,
  currency: currencyField.default("CRC"),
  method: methodField,
  categoryId: categoryIdField,
  note: optionalText(200),
  date: dayField.optional(),
  fxRate: rateField.optional(),
});

/** Edición de un movimiento desde el cierre. La moneda y el tipo de cambio se conservan. */
export const updateTransactionSchema = z.object({
  id: z.uuid(),
  amount: amountField,
  method: methodField,
  categoryId: z
    .string()
    .optional()
    .transform((s) => (s ? Number(s) : null))
    .pipe(z.number().int().positive().nullable()),
  note: optionalText(200),
  countsAsOwn: z.boolean(),
});

/** Marcar como hecha una repetición de un gasto planeado: crea el gasto real. */
export const plannedPaymentSchema = z.object({
  plannedId: z.coerce.number().int().positive(),
  dueDate: dayField,
  amount: amountField,
  method: methodField,
  date: dayField,
});

export const plannedOccurrenceSchema = z.object({
  plannedId: z.coerce.number().int().positive(),
  dueDate: dayField,
});

/** Usar un movimiento existente (ej. de Apple Pay) como pago de un gasto planeado. */
export const linkPlannedSchema = plannedOccurrenceSchema.extend({ id: z.uuid() });

export const categorizeSchema = z.object({
  id: z.uuid(),
  categoryId: categoryIdField,
  note: optionalText(200),
  countsAsOwn: z.boolean(),
});

/**
 * Lee el check "Cuenta para mis finanzas". Un checkbox sin marcar no se envía, así que el
 * formulario que lo muestra manda también `countsAsOwnSent`; si no viene, el movimiento cuenta.
 */
export function readCountsAsOwn(formData: FormData): boolean {
  if (!formData.has("countsAsOwnSent")) return true;
  return formData.get("countsAsOwn") === "1";
}

export const closeDaySchema = z.object({
  date: dayField,
  cashCounted: z
    .string()
    .trim()
    .optional()
    .transform((s, ctx) => {
      if (!s) return null;
      const v = parseAmountToMinor(s);
      if (v === null) {
        ctx.addIssue({ code: "custom", message: "El efectivo no es un monto válido" });
        return z.NEVER;
      }
      return v;
    }),
  note: optionalText(500),
});

export const incomeSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  amount: amountOrZeroField,
});

export const plannedExpenseSchema = z
  .object({
    name: z.string().trim().min(1, "Poné un nombre").max(80),
    categoryId: categoryIdField,
    amount: amountField,
    frequency: z.enum(frequencyEnum.enumValues),
    startDate: z.string({ error: "Elegí la fecha en el calendario" }).refine(isYmd, "Elegí la fecha en el calendario"),
    weekdaysOnly: z
      .string()
      .optional()
      .transform((s) => s === "on"),
  })
  .transform((v) => ({
    ...v,
    // Se guarda también el día del mes para mostrarlo y por compatibilidad con registros viejos.
    dueDay: v.frequency === "mensual" ? Number(v.startDate.slice(8, 10)) : null,
    weekdaysOnly: v.frequency === "diario" ? v.weekdaysOnly : false,
  }));

/** Cambiar el monto de un gasto planeado (en la unidad de su frecuencia). */
export const plannedAmountSchema = z.object({
  id: z.coerce.number().int().positive(),
  amount: amountField,
});

/** Cuerpo que envía el Atajo de iOS. El monto puede venir como "₡12 500,00", "$25.99" o número. */
export const applePayIngestSchema = z.object({
  merchant: z.string().trim().max(120).optional(),
  amount: z.union([z.string(), z.number()]).transform((v, ctx) => {
    const s = typeof v === "number" ? v.toFixed(2) : v;
    const minor = parseAmountToMinor(s);
    if (minor === null || minor <= 0) {
      ctx.addIssue({ code: "custom", message: "Monto inválido" });
      return z.NEVER;
    }
    return { minor, raw: s };
  }),
  currency: z.string().trim().toUpperCase().optional(),
  card: z.string().trim().max(60).optional(),
  /** ISO 8601 opcional; si no viene, se usa la hora del servidor. */
  date: z.string().optional(),
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export function firstError(err: z.ZodError): string {
  return err.issues[0]?.message ?? "Datos inválidos";
}
