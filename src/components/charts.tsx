"use client";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";

/** Paleta categórica validada (ranuras 1 y 2, par adyacente) y tintas de texto. */
const S1 = "#257de0", S2 = "#f47230", NAVY = "#24447e", GRID = "#eef1f5", AXIS = "#64748b";
const cop = (v: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(v);
const short = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : Math.abs(v) >= 1e3 ? `${Math.round(v / 1e3)} mil` : String(v));

function Tip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-slate-700">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-600">
          <span className="size-2 rounded-sm" style={{ background: p.color }} />{p.name}: <span className="font-medium text-slate-900 tabular-nums">{cop(p.value)}</span>
        </p>
      ))}
    </div>
  );
}
function Legend({ items }: { items: [string, string][] }) {
  return <div className="mb-2 flex gap-4 text-xs text-slate-600">{items.map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}</div>;
}

export function IncomeExpenseChart({ data }: { data: { label: string; ingresos: number; gastos: number }[] }) {
  return (
    <div>
      <Legend items={[[S1, "Ingresos recaudados"], [S2, "Gastos pagados"]]} />
      <div className="h-64" role="img" aria-label="Ingresos y gastos mensuales">
        <ResponsiveContainer>
          <BarChart data={data} barGap={2} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={short} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} width={56} />
            <Tooltip content={<Tip />} cursor={{ fill: "#f1f5f9" }} />
            <Bar dataKey="ingresos" name="Ingresos" fill={S1} radius={[4, 4, 0, 0]} maxBarSize={18} />
            <Bar dataKey="gastos" name="Gastos" fill={S2} radius={[4, 4, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function NetFlowChart({ data }: { data: { label: string; neto: number }[] }) {
  return (
    <div className="h-56" role="img" aria-label="Flujo de caja neto mensual">
      <ResponsiveContainer>
        <LineChart data={data}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={short} tick={{ fontSize: 11, fill: AXIS }} axisLine={false} tickLine={false} width={56} />
          <ReferenceLine y={0} stroke="#cbd5e1" />
          <Tooltip content={<Tip />} />
          <Line type="monotone" dataKey="neto" name="Resultado neto" stroke={NAVY} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Distribución en barras horizontales de una sola serie, con valor directo y enlace al detalle. */
export function HBars({ data, hrefBase }: { data: { label: string; value: number; href?: string }[]; hrefBase?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="py-6 text-center text-sm text-slate-500">Sin datos.</p>;
  return (
    <ul className="space-y-2">
      {data.map((d) => {
        const row = (
          <>
            <span className="w-36 shrink-0 truncate text-xs text-slate-600" title={d.label}>{d.label}</span>
            <span className="relative h-3 flex-1 rounded bg-slate-100">
              <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${(d.value / max) * 100}%`, background: NAVY }} />
            </span>
            <span className="w-8 text-right text-xs font-medium tabular-nums text-slate-800">{d.value}</span>
          </>
        );
        return <li key={d.label}>{d.href || hrefBase ? <Link href={d.href ?? `${hrefBase}${encodeURIComponent(d.label)}`} title={`${d.label}: ${d.value}`} className="flex items-center gap-2 rounded hover:bg-slate-50">{row}</Link> : <div className="flex items-center gap-2" title={`${d.label}: ${d.value}`}>{row}</div>}</li>;
      })}
    </ul>
  );
}
