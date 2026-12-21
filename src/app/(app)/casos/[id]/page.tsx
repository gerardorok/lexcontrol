import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { requireContext } from "@/lib/context";
import { getCase } from "@/server/cases";
import { statuses } from "@/server/matters";
import { members, memberOptions, pickers } from "@/server/common";
import { Badge, Card, CardHeader, DL, DemoBadge, EmptyState, PageHeader, Table, TBody, THead } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { CaseForm } from "@/components/forms/case-form";
import { MatterForm } from "@/components/forms/matter-form";
import { TaskForm } from "@/components/forms/legal-forms";
import { ActivityList } from "@/components/activity";
import { FinanceCards } from "@/components/finance-cards";
import { deleteCaseAction, updateCaseAction } from "@/actions/cases";
import { createMatterAction } from "@/actions/matters";
import { createTaskAction } from "@/actions/tasks";
import { CASE_STATUSES, MATTER_TYPES, PRIORITIES, TASK_STATUSES, label } from "@/lib/constants";
import { date } from "@/lib/format";

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getCase(ctx, id);
  if (!data) notFound();
  const { kase: k, matters, tasks, finance, activity } = data;
  const opts = await ctx.db(async (tx) => ({ ...(await pickers(tx, ["clients", "cases"])), members: memberOptions(await members(tx)), statuses: (await statuses(tx)).map((s: any) => [s.id, s.name] as [string, string]) }));
  return (
    <>
      <PageHeader crumbs={[{ href: "/casos", label: "Casos" }, { href: `/clientes/${k.client_id}`, label: k.client_name }, { label: k.code }]}
        title={<>{k.title}<DemoBadge show={k.is_demo} /></>}
        subtitle={<>{k.code} · {k.specialty} · <Badge tone="blue">{label(CASE_STATUSES, k.status)}</Badge></>}
        actions={ctx.can("matters.manage") && <>
          <Modal title="Nuevo expediente" size="lg" trigger={<><Plus className="size-4" />Nuevo expediente</>}>
            <MatterForm isNew action={createMatterAction} cases={opts.cases!} statuses={opts.statuses} members={opts.members} defaults={{ case_id: k.id, specialty: k.specialty, responsible_id: k.responsible_id }} />
          </Modal>
          <Modal title="Editar caso" size="lg" triggerVariant="secondary" trigger={<><Pencil className="size-4" />Editar</>}><CaseForm action={updateCaseAction.bind(null, k.id)} clients={opts.clients!} members={opts.members} defaults={k} /></Modal>
          {ctx.can("records.delete") && <ActionButton action={deleteCaseAction} fields={{ id: k.id }} variant="ghost" size="md" confirm="¿Eliminar este caso? Quedará registrado en la auditoría."><Trash2 className="size-4" /></ActionButton>}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title={`Expedientes (${matters.length})`} subtitle="Cada expediente es una unidad independiente de seguimiento procesal" />
            {matters.length === 0 ? <EmptyState title="Sin expedientes" description="Agregue el primer expediente de este caso." /> : (
              <Table><THead><th className="th">Código</th><th className="th">Tipo</th><th className="th">Despacho / autoridad</th><th className="th">Radicado</th><th className="th">Estado</th></THead>
                <TBody>{matters.map((m) => (
                  <tr key={m.id}><td className="td"><Link className="link font-mono text-xs" href={`/expedientes/${m.id}`}>{m.code}</Link></td><td className="td">{label(MATTER_TYPES, m.matter_type)}</td>
                    <td className="td">{m.authority ?? "—"}</td><td className="td font-mono text-xs">{m.filing_number ?? "—"}</td><td className="td"><Badge tone={m.color}>{m.status_name}</Badge></td></tr>))}
                </TBody></Table>)}
          </Card>
          <Card>
            <CardHeader title="Tareas del caso" actions={ctx.can("tasks.manage") && <Modal title="Nueva tarea" triggerVariant="secondary" trigger={<><Plus className="size-4" />Tarea</>}><TaskForm action={createTaskAction} members={opts.members} matters={opts.matters} cases={opts.cases} defaults={{ case_id: k.id }} /></Modal>} />
            {tasks.length === 0 ? <EmptyState title="Sin tareas" /> : (
              <ul className="divide-y divide-slate-100">{tasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                  <span className="min-w-0"><Link className="link" href={`/tareas/${t.id}`}>{t.title}</Link><span className="ml-2 text-xs text-slate-500">{t.responsible_name} · {t.due_date ? date(t.due_date) : "sin fecha"}</span></span>
                  <span className="flex gap-1"><Badge tone={t.priority === "critica" ? "red" : t.priority === "alta" ? "amber" : "slate"}>{label(PRIORITIES, t.priority)}</Badge><Badge>{label(TASK_STATUSES, t.status)}</Badge></span>
                </li>))}</ul>)}
          </Card>
          {finance && <Card className="p-5"><p className="mb-3 text-sm font-semibold">Finanzas del caso</p><FinanceCards f={finance} /></Card>}
        </div>
        <div className="space-y-6">
          <Card className="p-5"><DL cols={1} items={[["Cliente", <Link key="c" className="link" href={`/clientes/${k.client_id}`}>{k.client_name}</Link>], ["Tipo de actuación", k.action_type], ["Abogado responsable", k.responsible_name], ["Fecha de apertura", date(k.opened_at)], ["Descripción", k.description], ["Observaciones", k.notes]]} /></Card>
          <Card><CardHeader title="Historial" /><ActivityList items={activity.slice(0, 15)} /></Card>
        </div>
      </div>
    </>
  );
}
