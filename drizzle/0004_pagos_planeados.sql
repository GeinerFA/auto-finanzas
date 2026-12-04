CREATE TABLE "planned_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"planned_expense_id" integer NOT NULL,
	"due_date" date NOT NULL,
	"transaction_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planned_payments_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
ALTER TABLE "planned_payments" ADD CONSTRAINT "planned_payments_planned_expense_id_planned_expenses_id_fk" FOREIGN KEY ("planned_expense_id") REFERENCES "public"."planned_expenses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_payments" ADD CONSTRAINT "planned_payments_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planned_payments_occurrence_idx" ON "planned_payments" USING btree ("planned_expense_id","due_date");