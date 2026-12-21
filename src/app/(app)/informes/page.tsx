import Link from "next/link";
import { FileSpreadsheet, FileText } from "lucide-react";
import { requireContext } from "@/lib/context";
import { buildReport, REPORT_TYPES } from "@/server/reports";
import { statuses } from "@/server/matters";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Alert, Card, CardHeader, EmptyState, PageHeader, Table, TBody, THead, btn } from "@/components/ui";
import { FilterBar, FilterDate, FilterSelect } from "@/components/ui/filters";
import { SPECIALTIES } from "@/lib/constants";
import { date, money, number } from "@/lib/format";
import { cn } from "@/lib/cn";
export const metadata = { title: "Informes" };

export default async function ReportsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext("reports.view");
  const sp = await searchParams;
  const types = REPORT_TYPES.filter(([, , g]) => g === "legal" || ctx.can("finance.view"));
  const type = types.some(([k]) => k === sp.type) ? sp.type! : types[0][0];
  const f = { from: sp.from, to: sp.to, client: sp.client, lawyer: sp.lawyer, matter: sp.matter, status: sp.status, specialty: sp.specialty };
  const [report, opts] = await Promise.all([
    buildReport(ctx, type, f),
    ctx.db(async (tx) => ({ ...(await pickers(tx, ["clients", "matters"])), members: memberOptions(await members(tx)), statuses: (await statuses(tx, false)).map((s: any) => [s.id, s.name] as [string, string]) })),
  ]);
  const qs = new URLSearchParams(Object.entries({ ...f, type }).filter(([, v]) => v) as [string, string][]).toString();
  const cell = (v: any, t?: string) => v === null || v === undefined || v === "" ? "—" : t === "money" ? money(Number(v)) : t === "date" ? date(String(v).slice(0, 10)) : t === "number" ? number(Number(v)) : String(v);
  return (
    <>
      <PageHeader title="Informes" subtitle="Informes de gestión jurídica y administrativa con exportación a PDF y Excel"
        actions={<><a href={`/api/informes?${qs}&format=pdf`} className={btn("secondary")}><FileText className="size-4" />Exportar PDF</a><a href={`/api/informes?${qs}&format=xlsx`} className={btn("primary")}><FileSpreadsheet className="size-4" />Exportar Excel</a></>} />
      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <Card className="h-fit p-2">
          {(["legal", "finance"] as const).map((g) => (
            <div key={g} className="mb-2">
              <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{g === "legal" ? "Gestión jurídica" : "Gestión financiera"}</p>
              {types.filter(([, , gg]) => gg === g).map(([k, l]) => (
                <Link key={k} href={`/informes?${new URLSearchParams({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v) as [string, string][]), type: k })}`}
                  className={cn("block rounded-md px-3 py-1.5 text-sm", k === type ? "bg-navy-700 text-white" : "text-slate-600 hover:bg-slate-100")}>{l}</Link>
              ))}
            </div>
          ))}
        </Card>
        <Card className="min-w-0">
          <CardHeader title={report.title} subtitle={`${report.rows.length} registros`} />
          <FilterBar search={false}>
            <FilterDate name="from" label="Desde" /><FilterDate name="to" label="Hasta" />
            <FilterSelect name="client" placeholder="Cliente" options={opts.clients!} />
            <FilterSelect name="lawyer" placeholder="Abogado" options={opts.members} />
            <FilterSelect name="matter" placeholder="Expediente" options={opts.matters!} />
            {type.startsWith("expedientes") && <FilterSelect name="specialty" placeholder="Especialidad" options={SPECIALTIES.map((s) => [s, s] as const)} />}
            {type.startsWith("expedientes") && <FilterSelect name="status" placeholder="Estado" options={opts.statuses} />}
          </FilterBar>
          {report.note && <div className="p-3"><Alert tone="blue">{report.note}</Alert></div>}
          {report.rows.length === 0 ? <EmptyState title="Sin registros" description="Ajuste los filtros del informe." /> : (
            <Table>
              <THead>{report.columns.map((c) => <th key={c.key} className={cn("th", ["money", "number"].includes(c.type ?? "") && "text-right")}>{c.label}</th>)}</THead>
              <TBody>
                {report.rows.slice(0, 500).map((r, i) => <tr key={i}>{report.columns.map((c) => <td key={c.key} className={cn("td", ["money", "number"].includes(c.type ?? "") && "text-right tabular-nums", c.type === "date" && "whitespace-nowrap")}>{cell(r[c.key], c.type)}</td>)}</tr>)}
                {report.totals && <tr className="bg-slate-50 font-semibold">{report.columns.map((c, i) => <td key={c.key} className={cn("td", ["money", "number"].includes(c.type ?? "") && "text-right tabular-nums")}>{i === 0 ? "Total" : report.totals![c.key] !== undefined ? cell(report.totals![c.key], c.type) : ""}</td>)}</tr>}
              </TBody>
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
