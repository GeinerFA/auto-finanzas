import {
  bigint,
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const currencyEnum = pgEnum("currency", ["CRC", "USD"]);
export const methodEnum = pgEnum("payment_method", [
  "apple_pay",
  "efectivo",
  "sinpe",
  "tarjeta",
  "transferencia",
]);
export const sourceEnum = pgEnum("tx_source", ["manual", "shortcut"]);
export const statusEnum = pgEnum("tx_status", ["pending", "confirmed"]);
export const frequencyEnum = pgEnum("plan_frequency", ["mensual", "quincenal", "semanal", "diario"]);

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    /** Día calendario en America/Costa_Rica (YYYY-MM-DD). */
    localDate: date("local_date", { mode: "string" }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: currencyEnum("currency").notNull().default("CRC"),
    /** Colones por dólar al momento del registro (solo USD). */
    fxRate: numeric("fx_rate", { precision: 12, scale: 4 }),
    method: methodEnum("method").notNull(),
    categoryId: integer("category_id").references(() => categories.id),
    merchant: text("merchant"),
    cardName: text("card_name"),
    note: text("note"),
    source: sourceEnum("source").notNull().default("manual"),
    status: statusEnum("status").notNull().default("confirmed"),
    /** false = compra con una tarjeta ajena: se muestra pero no suma en totales ni presupuesto. */
    countsAsOwn: boolean("counts_as_own").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("transactions_local_date_idx").on(t.localDate)],
);

export const fxRates = pgTable("fx_rates", {
  id: serial("id").primaryKey(),
  date: date("date", { mode: "string" }).notNull().unique(),
  rate: numeric("rate", { precision: 12, scale: 4 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const budgets = pgTable(
  "budgets",
  {
    id: serial("id").primaryKey(),
    /** Ej. "2026-11-Q2" */
    periodKey: text("period_key").notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("budgets_period_category_idx").on(t.periodKey, t.categoryId)],
);

export const monthlyIncomes = pgTable("monthly_incomes", {
  /** "YYYY-MM" */
  month: text("month").primaryKey(),
  amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const plannedExpenses = pgTable("planned_expenses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id),
  /** CRC, en la unidad de su frecuencia (por mes, quincena, semana o día). */
  amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
  frequency: frequencyEnum("frequency").notNull(),
  dueDay: smallint("due_day"),
  /** Primera fecha (YYYY-MM-DD); de ahí salen las repeticiones según la frecuencia. Null en registros viejos. */
  startDate: date("start_date", { mode: "string" }),
  weekdaysOnly: boolean("weekdays_only").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Pago hecho de una repetición de un gasto planeado: une la fecha que tocaba (`due_date`)
 * con el movimiento real que se registró. Borrar el movimiento borra el pago.
 */
export const plannedPayments = pgTable(
  "planned_payments",
  {
    id: serial("id").primaryKey(),
    plannedExpenseId: integer("planned_expense_id")
      .notNull()
      .references(() => plannedExpenses.id),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    transactionId: uuid("transaction_id")
      .notNull()
      .unique()
      .references(() => transactions.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("planned_payments_occurrence_idx").on(t.plannedExpenseId, t.dueDate)],
);

export const dailyCloses = pgTable("daily_closes", {
  date: date("date", { mode: "string" }).primaryKey(),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
  cashCountedMinor: bigint("cash_counted_minor", { mode: "number" }),
  note: text("note"),
});

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type PlannedExpense = typeof plannedExpenses.$inferSelect;
export type Currency = (typeof currencyEnum.enumValues)[number];
export type PaymentMethod = (typeof methodEnum.enumValues)[number];
export type Frequency = (typeof frequencyEnum.enumValues)[number];
