import { getCategories, latestFxRate } from "@/lib/data";
import { isYmd } from "@/lib/periods";
import { ExpenseForm } from "./expense-form";

export const dynamic = "force-dynamic";

export default async function NuevoGastoPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; m?: string }>;
}) {
  const { d, m } = await searchParams;
  const [categories, rate] = await Promise.all([getCategories(), latestFxRate()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Registrá un gasto</h1>
      <ExpenseForm
        categories={categories.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji }))}
        defaultRate={rate}
        date={d && isYmd(d) ? d : undefined}
        defaultMethod={m === "sinpe" ? "sinpe" : "efectivo"}
      />
    </div>
  );
}
