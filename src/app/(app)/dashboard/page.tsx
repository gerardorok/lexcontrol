import Link from "next/link";
import { Users, Briefcase, FolderOpen, FolderCheck, Gavel, Timer, AlertOctagon, ListTodo, CheckCircle2, Handshake, Banknote, Receipt, Wallet } from "lucide-react";
import { requireContext } from "@/lib/context";
import { dashboardData } from "@/server/dashboard";
import { priorityAlerts } from "@/server/alerts";
import { Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { HBars, IncomeExpenseChart } from "@/components/charts";
import { Light } from "@/components/legal";
import { money } from "@/lib/format";
export const metadata = { title: "Panel general" };

export default async function Dashboard() {
  const ctx = await requireContext();
  const [d, alerts] = await Promise.all([dashboardData(ctx), priorityAlerts(ctx, 50)]);
  const { k, finance: f } = d;
  const totalTasks = k.tasks_done + k.tasks_open;
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Bogota" }).format(new Date()));
  return (
    <>
      <PageHeader title={`${hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches"}, ${ctx.user.fullName.split(" ")[0]}`}
        subtitle={<>{new Intl.DateTimeFormat("es-CO", { dateStyle: "full", timeZone: "America/Bogota" }).format(new Date())} · {ctx.org.name}{!ctx.tenant.scopeAll && " · mostrando sus expedientes asignados"}</>} />

      <section className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {ctx.can("clients.view") && <StatCard label="Total de clientes" value={k.clients} href="/clientes" icon={<Users className="size-4" />} />}
        <StatCard label="Casos activos" value={k.cases_active} href="/casos" icon={<Briefcase className="size-4" />} tone="blue" />
        <StatCard label="Expedientes activos" value={k.matters_active} href="/expedientes?state=activos" icon={<FolderOpen className="size-4" />} tone="blue" />
        <StatCard label="Expedientes terminados" value={k.matters_closed} href="/expedientes?state=terminados" icon={<FolderCheck className="size-4" />} />
        <StatCard label="Audiencias próximas" value={k.hearings} hint="Próximos 30 días" href="/agenda?category=audiencia&view=mes" icon={<Gavel className="size-4" />} />
        <StatCard label="Términos próximos a vencer" value={k.terms_soon} hint={`≤ ${ctx.org.settings.term_warning_days} días`} href="/terminos?light=amarillo" icon={<Timer className="size-4" />} tone="amber" />
        <StatCard label="Términos vencidos" value={k.terms_overdue} hint={k.terms_unconfirmed ? `${k.terms_unconfirmed} por confirmar` : undefined} href="/terminos?light=rojo" icon={<AlertOctagon className="size-4" />} tone="red" />
        <StatCard label="Tareas pendientes" value={k.tasks_open} href="/tareas?view=lista&status=pendiente" icon={<ListTodo className="size-4" />} tone="amber" />
        <StatCard label="Tareas completadas" value={k.tasks_done} hint={totalTasks ? `${Math.round((k.tasks_done / totalTasks) * 100)}% de cumplimiento` : undefined} href="/tareas?view=lista&status=completada" icon={<CheckCircle2 className="size-4" />} tone="green" />
        {f && <StatCard label="Honorarios pactados" value={money(f.summary.agreed)} href="/finanzas?tab=honorarios" icon={<Handshake className="size-4" />} />}
        {f && <StatCard label="Ingresos recaudados" value={money(f.summary.incomeTotal)} href="/finanzas?tab=ingresos" icon={<Banknote className="size-4" />} tone="green" />}
        {f && <StatCard label="Gastos acumulados" value={money(f.summary.expensesPaid)} href="/finanzas?tab=gastos" icon={<Receipt className="size-4" />} />}
        {f && <StatCard label="Cuentas por cobrar" value={money(f.summary.pending)} hint={f.summary.overdue ? `${money(f.summary.overdue)} vencido` : "Pactado − recaudado"} href="/finanzas?tab=honorarios" icon={<Wallet className="size-4" />} tone="amber" />}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" id="alertas">
          <CardHeader title="Alertas prioritarias" subtitle="Términos, audiencias y tareas según los umbrales configurados" />
          {alerts.length === 0 ? <EmptyState title="Sin alertas" description="No hay términos, audiencias ni tareas que requieran atención inmediata." /> : (
            <ul className="max-h-[26rem] divide-y divide-slate-100 overflow-y-auto">
              {alerts.map((a, i) => (
                <li key={i}><Link href={a.href} className="flex items-start gap-3 px-5 py-3 hover:bg-slate-50">
                  <span className="mt-1.5"><Light light={a.light} /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-slate-800">{a.title}</span><span className="block text-xs text-slate-500">{a.detail}</span></span>
                  <span className="text-[11px] uppercase tracking-wide text-slate-400">{{ termino: "Término", termino_por_confirmar: "Por confirmar", tarea: "Tarea", audiencia: "Audiencia" }[a.kind]}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Expedientes por estado" />
          <div className="p-5"><HBars data={d.byStatus.map((s: any) => ({ label: s.label, value: s.value, href: `/expedientes?status=${s.id}` }))} /></div>
        </Card>
        {f && <Card className="xl:col-span-2"><CardHeader title="Evolución mensual: ingresos y gastos" subtitle="Dinero efectivamente recibido y pagado" actions={<Link className="link text-xs" href="/finanzas">Panel financiero</Link>} /><div className="p-5"><IncomeExpenseChart data={f.series} /></div></Card>}
        <Card>
          <CardHeader title="Casos por especialidad" />
          <div className="p-5"><HBars data={d.bySpecialty.map((s: any) => ({ label: s.label, value: s.value, href: `/casos?specialty=${encodeURIComponent(s.label)}` }))} /></div>
        </Card>
        <Card className={f ? "xl:col-span-3" : "xl:col-span-2"}>
          <CardHeader title="Productividad y cumplimiento de tareas" subtitle="Tareas completadas en los últimos 90 días y pendientes por responsable" />
          {d.productivity.length === 0 ? <EmptyState title="Sin tareas asignadas" /> : (
            <div className="overflow-x-auto"><table className="min-w-full text-sm">
              <thead className="bg-slate-50/70"><tr><th className="th">Responsable</th><th className="th text-right">Completadas</th><th className="th text-right">A tiempo</th><th className="th">Cumplimiento</th><th className="th text-right">Abiertas</th><th className="th text-right">Vencidas</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{d.productivity.map((p: any) => {
                const rate = p.done ? Math.round((p.on_time / p.done) * 100) : null;
                return (<tr key={p.label}><td className="td">{p.label}</td><td className="td text-right tabular-nums">{p.done}</td><td className="td text-right tabular-nums">{p.on_time}</td>
                  <td className="td w-48">{rate === null ? <span className="text-xs text-slate-400">—</span> : <span className="flex items-center gap-2"><span className="h-2 flex-1 rounded bg-slate-100"><span className="block h-2 rounded bg-navy-600" style={{ width: `${rate}%` }} /></span><span className="w-9 text-right text-xs tabular-nums">{rate}%</span></span>}</td>
                  <td className="td text-right tabular-nums">{p.open}</td><td className={`td text-right tabular-nums ${p.overdue ? "font-semibold text-rose-700" : ""}`}>{p.overdue}</td></tr>);
              })}</tbody></table></div>
          )}
        </Card>
      </div>
    </>
  );
}
