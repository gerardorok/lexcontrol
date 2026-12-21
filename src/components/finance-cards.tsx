import { money } from "@/lib/format";

/** Resumen financiero que distingue pactado, recaudado, pendiente y resultado de caja. */
export function FinanceCards({ f }: { f: { agreed: number; collected: number; income_total?: number; incomeTotal?: number; expenses?: number; expensesPaid?: number; invoiced?: number } }) {
  const income = f.incomeTotal ?? f.income_total ?? 0;
  const exp = f.expensesPaid ?? f.expenses ?? 0;
  const items: [string, number, string, string?][] = [
    ["Honorarios pactados", f.agreed, "text-slate-900"],
    ...(f.invoiced !== undefined ? [["Honorarios facturados", f.invoiced, "text-slate-900"] as [string, number, string]] : []),
    ["Honorarios recaudados", f.collected, "text-emerald-700"],
    ["Saldo pendiente de cobro", f.agreed - f.collected, f.agreed - f.collected > 0 ? "text-amber-700" : "text-slate-900", "Pactado − recaudado"],
    ["Gastos pagados", exp, "text-rose-700"],
    ["Resultado neto de caja", income - exp, income - exp >= 0 ? "text-navy-700" : "text-rose-700", "Ingresos recibidos − gastos pagados"],
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 md:grid-cols-3 xl:grid-cols-6">
      {items.map(([l, v, c, h]) => (
        <div key={l} className="bg-white p-3">
          <p className="text-[11px] font-medium text-slate-500">{l}</p>
          <p className={`mt-1 text-base font-semibold tabular-nums ${c}`}>{money(v)}</p>
          {h && <p className="text-[10px] text-slate-400">{h}</p>}
        </div>
      ))}
    </div>
  );
}
