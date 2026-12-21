import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Trash2, Timer, ListChecks, CalendarPlus, FilePlus2, ArrowDownUp, X } from "lucide-react";
import { requireContext } from "@/lib/context";
import { getMatter, matterHistory, matterProceedings, statuses } from "@/server/matters";
import { listDeadlines, listDocuments, listEvents, listTasks, termRules } from "@/server/legal";
import { financeForMatter } from "@/server/finance";
import { members, memberOptions, pickers } from "@/server/common";
import { Badge, Card, CardHeader, DL, DemoBadge, EmptyState, PageHeader, Tabs, Table, TBody, THead, Alert } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { ActionForm, Field, FormActions, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { MatterForm } from "@/components/forms/matter-form";
import { DeadlineForm } from "@/components/forms/deadline-form";
import { DocumentForm, EventForm, ProceedingForm, TaskForm } from "@/components/forms/legal-forms";
import { ExpenseForm, FeeForm, IncomeForm, InvoiceForm } from "@/components/forms/finance-forms";
import { DeadlineTable, DocumentTable, EventList, TaskTable } from "@/components/legal";
import { ActivityList } from "@/components/activity";
import { FinanceCards } from "@/components/finance-cards";
import { addAssigneeAction, changeMatterStatusAction, deleteMatterAction, removeAssigneeAction, updateMatterAction } from "@/actions/matters";
import { createProceedingAction, deleteProceedingAction, updateProceedingAction } from "@/actions/proceedings";
import { createEventAction } from "@/actions/events";
import { createTaskAction } from "@/actions/tasks";
import { uploadDocumentAction } from "@/actions/documents";
import { createExpenseAction, createFeeAction, createIncomeAction, createInvoiceAction } from "@/actions/finance";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, FEE_TYPES, INCOME_KINDS, MATTER_TYPES, PAYMENT_METHODS, label } from "@/lib/constants";
import { date, dateTime, money } from "@/lib/format";

type Tab = "resumen" | "procesal" | "actuaciones" | "agenda" | "tareas" | "documentos" | "finanzas" | "historial";

export default async function MatterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: Tab; order?: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = sp.tab ?? "resumen";
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getMatter(ctx, id);
  if (!data) notFound();
  const { matter: m, assignees, counts } = data;
  const can = ctx.can;
  const base = `/expedientes/${id}`;

  const shared = await ctx.db(async (tx) => ({
    members: memberOptions(await members(tx)),
    statuses: (await statuses(tx)).map((s: any) => [s.id, s.name] as [string, string]),
    rules: await termRules(tx),
  }));

  const tabs = [
    { key: "resumen", label: "Resumen", href: base },
    { key: "procesal", label: "Información procesal", href: `${base}?tab=procesal` },
    { key: "actuaciones", label: "Actuaciones", href: `${base}?tab=actuaciones`, count: counts.proceedings },
    { key: "agenda", label: "Agenda y términos", href: `${base}?tab=agenda`, count: counts.deadlines + counts.events },
    { key: "tareas", label: "Tareas", href: `${base}?tab=tareas`, count: counts.tasks },
    ...(can("documents.view") ? [{ key: "documentos", label: "Documentos", href: `${base}?tab=documentos`, count: counts.documents }] : []),
    ...(can("finance.view") ? [{ key: "finanzas", label: "Finanzas", href: `${base}?tab=finanzas` }] : []),
    { key: "historial", label: "Historial", href: `${base}?tab=historial` },
  ];

  const newTask = can("tasks.manage") && <Modal title="Nueva tarea del expediente" triggerVariant="secondary" trigger={<><ListChecks className="size-4" />Tarea</>}><TaskForm action={createTaskAction} members={shared.members} matterId={id} /></Modal>;
  const newEvent = can("agenda.manage") && <Modal title="Nuevo evento" size="lg" triggerVariant="secondary" trigger={<><CalendarPlus className="size-4" />Evento</>}><EventForm action={createEventAction} members={shared.members} matterId={id} defaults={{ responsible_id: m.responsible_id }} /></Modal>;
  const newDeadline = can("proceedings.manage") && <Modal title="Nuevo término procesal" size="lg" triggerVariant="secondary" trigger={<><Timer className="size-4" />Término</>}><DeadlineForm matterId={id} rules={shared.rules} members={shared.members} defaults={{ jurisdiction: m.jurisdiction }} /></Modal>;
  const newDoc = can("documents.manage") && <Modal title="Cargar documento" triggerVariant="secondary" trigger={<><FilePlus2 className="size-4" />Documento</>}><DocumentForm action={uploadDocumentAction} defaults={{ matter_id: id }} /></Modal>;

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/expedientes", label: "Expedientes" }, { href: `/clientes/${m.client_id}`, label: m.client_name }, { href: `/casos/${m.case_id}`, label: m.case_code }, { label: m.code }]}
        title={<span className="flex flex-wrap items-center gap-3"><span className="font-mono">{m.code}</span><Badge tone={m.color} className="!text-xs">{m.status_name}</Badge><DemoBadge show={m.is_demo} /></span>}
        subtitle={<>{m.case_title} · {m.client_name}{m.filing_number && <> · Radicado <span className="font-mono">{m.filing_number}</span></>}</>}
        actions={<>
          {can("proceedings.manage") && <Modal title="Registrar actuación" size="lg" trigger={<><Plus className="size-4" />Actuación</>}><ProceedingForm action={createProceedingAction} matterId={id} defaults={{ authority: m.authority }} /></Modal>}
          {newDeadline}{newEvent}{newTask}{newDoc}
          {can("matters.manage") && <Modal title="Editar expediente" size="lg" triggerVariant="ghost" trigger={<Pencil className="size-4" />}>
            <MatterForm action={updateMatterAction.bind(null, id)} cases={(await ctx.db((tx) => pickers(tx, ["cases"]))).cases!} statuses={shared.statuses} members={shared.members} defaults={m} />
          </Modal>}
          {can("matters.manage") && can("records.delete") && <ActionButton action={deleteMatterAction} fields={{ id }} variant="ghost" size="md" confirm={`¿Eliminar el expediente ${m.code}? El código no se reutiliza y la operación queda auditada.`}><Trash2 className="size-4" /></ActionButton>}
        </>} />
      <Tabs tabs={tabs} active={tab} />

      {tab === "resumen" && <Summary ctx={ctx} m={m} id={id} assignees={assignees} membersOpts={shared.members} />}

      {tab === "procesal" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <DL items={[
              ["Código", <span key="c" className="font-mono">{m.code}</span>], ["Tipo de expediente", label(MATTER_TYPES, m.matter_type)],
              ["Jurisdicción", m.jurisdiction], ["Especialidad", m.specialty], ["Tipo de proceso", m.process_type],
              ["Despacho / autoridad", m.authority], ["Número de radicación", m.filing_number && <span key="r" className="font-mono">{m.filing_number}</span>],
              ["Demandante", m.plaintiff], ["Demandado", m.defendant], ["Apoderados", m.attorneys],
              ["Fecha de presentación", m.filed_at && date(m.filed_at)], ["Fecha de admisión", m.admitted_at && date(m.admitted_at)],
              ["Cuantía", m.amount !== null ? money(m.amount) : null], ["Abogado responsable", m.responsible_name],
              ["Fecha de terminación", m.closed_at && date(m.closed_at)], ["Creado", `${dateTime(m.created_at)} por ${m.created_by_name ?? "—"}`],
            ]} />
            {m.notes && <div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-medium text-slate-500">Observaciones</p><p className="mt-1 whitespace-pre-wrap text-sm">{m.notes}</p></div>}
          </Card>
          {can("matters.manage") && (
            <Card>
              <CardHeader title="Cambiar estado procesal" subtitle="El cambio queda en el historial del expediente" />
              <div className="p-5">
                <ActionForm action={changeMatterStatusAction} onSuccess="reset" successMessage="Estado actualizado.">
                  <input type="hidden" name="id" value={id} />
                  <Field name="status_id" label="Nuevo estado" required><Select name="status_id" defaultValue={m.status_id} options={shared.statuses} /></Field>
                  <Field name="note" label="Nota del cambio"><Textarea name="note" rows={2} /></Field>
                  <SubmitButton className="w-full">Actualizar estado</SubmitButton>
                </ActionForm>
              </div>
            </Card>
          )}
        </div>
      )}

      {tab === "actuaciones" && <Proceedings ctx={ctx} id={id} order={sp.order === "asc" ? "asc" : "desc"} shared={shared} m={m} />}

      {tab === "agenda" && <AgendaTab ctx={ctx} id={id} actions={<>{newDeadline}{newEvent}</>} />}

      {tab === "tareas" && <TasksTab ctx={ctx} id={id} action={newTask} />}

      {tab === "documentos" && can("documents.view") && <DocsTab ctx={ctx} id={id} action={newDoc} />}

      {tab === "finanzas" && can("finance.view") && <FinanceTab ctx={ctx} id={id} m={m} membersOpts={shared.members} />}

      {tab === "historial" && <HistoryTab ctx={ctx} id={id} />}
    </>
  );
}

async function Summary({ ctx, m, id, assignees, membersOpts }: any) {
  const [deadlines, events, tasks, procs] = await ctx.db(async (tx: any) => [
    await listDeadlines(tx, { matter: id, open: "1" }), await listEvents(tx, { matter: id, from: new Date().toISOString() }),
    await listTasks(tx, { matter: id, open: "1" }), await matterProceedings(tx, id, "desc"),
  ]);
  const fin = ctx.can("finance.view") ? (await financeForMatter(ctx, id)).summary : null;
  const pending = deadlines.filter((d: any) => d.status === "por_confirmar").length;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        {pending > 0 && <Alert tone="amber" title={`${pending} término(s) por confirmar`}>Las fechas mostradas son sugeridas por el sistema y deben ser verificadas y confirmadas por un abogado.</Alert>}
        <Card><CardHeader title="Términos abiertos" actions={<Link className="link text-xs" href={`/expedientes/${id}?tab=agenda`}>Ver agenda</Link>} />
          <DeadlineTable items={deadlines.slice(0, 5)} settings={ctx.org.settings} canEdit={ctx.can("proceedings.manage")} canDelete={false} /></Card>
        <Card><CardHeader title="Próximos eventos" /><EventList items={events.slice(0, 5)} /></Card>
        <Card><CardHeader title="Últimas actuaciones" actions={<Link className="link text-xs" href={`/expedientes/${id}?tab=actuaciones`}>Ver cronología</Link>} />
          {procs.length === 0 ? <EmptyState title="Sin actuaciones" /> : <ul className="divide-y divide-slate-100">{procs.slice(0, 5).map((p: any) => (
            <li key={p.id} className="px-5 py-3 text-sm"><span className="text-xs text-slate-500">{date(p.occurred_on)}</span> · <span className="font-medium">{p.action_type}</span><p className="line-clamp-2 text-slate-600">{p.description}</p></li>))}</ul>}
        </Card>
      </div>
      <div className="space-y-6">
        <Card className="p-5"><DL cols={1} items={[["Despacho / autoridad", m.authority], ["Proceso", [m.process_type, m.specialty].filter(Boolean).join(" · ")], ["Demandante", m.plaintiff], ["Demandado", m.defendant], ["Responsable", m.responsible_name]]} /></Card>
        <Card>
          <CardHeader title="Equipo asignado" subtitle="Además del responsable, pueden ver y gestionar el expediente" />
          <ul className="divide-y divide-slate-100">
            {assignees.length === 0 && <li className="px-5 py-3 text-sm text-slate-500">Sin miembros adicionales.</li>}
            {assignees.map((a: any) => (
              <li key={a.user_id} className="flex items-center justify-between px-5 py-2 text-sm">{a.full_name}
                {ctx.can("matters.manage") && <ActionButton action={removeAssigneeAction} fields={{ matter_id: id, user_id: a.user_id }} variant="ghost" title="Quitar"><X className="size-3.5" /></ActionButton>}
              </li>))}
          </ul>
          {ctx.can("matters.manage") && (
            <div className="border-t border-slate-100 p-4">
              <ActionForm action={addAssigneeAction} onSuccess="reset" className="flex gap-2 space-y-0">
                <input type="hidden" name="matter_id" value={id} />
                <Select name="user_id" placeholder="Agregar miembro…" options={membersOpts.filter(([uid]: any) => uid !== m.responsible_id && !assignees.some((a: any) => a.user_id === uid))} />
                <SubmitButton variant="secondary">Agregar</SubmitButton>
              </ActionForm>
            </div>
          )}
        </Card>
        {fin && <Card className="p-5"><p className="mb-3 text-sm font-semibold">Finanzas</p>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Pactado</dt><dd className="tabular-nums">{money(fin.agreed)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Recaudado</dt><dd className="tabular-nums text-emerald-700">{money(fin.collected)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Pendiente de cobro</dt><dd className="tabular-nums text-amber-700">{money(fin.pending)}</dd></div>
            <div className="flex justify-between border-t border-slate-100 pt-2"><dt className="text-slate-500">Resultado de caja</dt><dd className="font-semibold tabular-nums">{money(fin.netCash)}</dd></div>
          </dl></Card>}
      </div>
    </div>
  );
}

async function Proceedings({ ctx, id, order, shared, m }: any) {
  const procs = await ctx.db((tx: any) => matterProceedings(tx, id, order));
  const canP = ctx.can("proceedings.manage");
  return (
    <Card>
      <CardHeader title="Cronología de actuaciones" subtitle="Registro procesal del expediente"
        actions={<Link href={`/expedientes/${id}?tab=actuaciones&order=${order === "asc" ? "desc" : "asc"}`} className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-navy-700"><ArrowDownUp className="size-3.5" />{order === "asc" ? "Más antiguas primero" : "Más recientes primero"}</Link>} />
      {procs.length === 0 ? <EmptyState title="Sin actuaciones registradas" description="Registre autos, notificaciones, memoriales, audiencias y demás actuaciones del proceso." /> : (
        <ol className="relative px-5 py-4">
          {procs.map((p: any) => (
            <li key={p.id} className="relative border-l-2 border-slate-200 pb-6 pl-6 last:pb-0">
              <span className="absolute -left-[7px] top-1 size-3 rounded-full border-2 border-white bg-navy-600 ring-1 ring-navy-600" />
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-sm font-semibold text-slate-900">{p.action_type}</span>
                <span className="text-xs text-slate-500">{date(p.occurred_on)}</span>
                {p.notified_on && <Badge tone="sky">Notificada {date(p.notified_on)}</Badge>}
                {p.n_deadlines > 0 && <Badge tone="amber">{p.n_deadlines} término(s)</Badge>}
                {p.n_tasks > 0 && <Badge tone="blue">{p.n_tasks} tarea(s)</Badge>}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{p.description}</p>
              <p className="mt-1 text-xs text-slate-500">{p.authority && <>{p.authority} · </>}Registrada por {p.created_by_name} el {dateTime(p.created_at)}</p>
              {p.notes && <p className="mt-1 text-xs italic text-slate-500">{p.notes}</p>}
              {p.docs?.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{p.docs.map((d: any) => <Link key={d.id} href={`/documentos/${d.id}`} className="rounded border border-slate-200 px-2 py-0.5 text-xs text-navy-700 hover:bg-slate-50">📎 {d.title}</Link>)}</div>}
              {canP && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Modal title="Generar término desde la actuación" size="lg" triggerVariant="subtle" triggerClassName="!px-2 !py-1 !text-xs" trigger={<><Timer className="size-3.5" />Término</>}>
                    <DeadlineForm matterId={id} proceedingId={p.id} rules={shared.rules} members={shared.members} defaults={{ base_date: p.notified_on ?? p.occurred_on, action_type: p.action_type, title: `Término: ${p.action_type} (${p.occurred_on})`, jurisdiction: m.jurisdiction }} />
                  </Modal>
                  {ctx.can("tasks.manage") && <Modal title="Generar tarea" triggerVariant="subtle" triggerClassName="!px-2 !py-1 !text-xs" trigger={<><ListChecks className="size-3.5" />Tarea</>}>
                    <TaskForm action={createTaskAction} members={shared.members} matterId={id} defaults={{ proceeding_id: p.id, title: `Revisar: ${p.action_type}` }} /></Modal>}
                  {ctx.can("agenda.manage") && <Modal title="Generar evento" size="lg" triggerVariant="subtle" triggerClassName="!px-2 !py-1 !text-xs" trigger={<><CalendarPlus className="size-3.5" />Evento</>}>
                    <EventForm action={createEventAction} members={shared.members} matterId={id} defaults={{ proceeding_id: p.id, title: p.action_type, category: "audiencia" }} /></Modal>}
                  {ctx.can("documents.manage") && <Modal title="Adjuntar documento" triggerVariant="subtle" triggerClassName="!px-2 !py-1 !text-xs" trigger={<><FilePlus2 className="size-3.5" />Documento</>}>
                    <DocumentForm action={uploadDocumentAction} defaults={{ proceeding_id: p.id, title: p.action_type, category: "providencia" }} /></Modal>}
                  <Modal title="Editar actuación" size="lg" triggerVariant="ghost" triggerClassName="!px-2 !py-1 !text-xs" trigger={<><Pencil className="size-3.5" />Editar</>}>
                    <ProceedingForm action={updateProceedingAction.bind(null, p.id)} matterId={id} defaults={p} /></Modal>
                  {ctx.can("records.delete") && <ActionButton action={deleteProceedingAction} fields={{ id: p.id }} variant="ghost" confirm="¿Eliminar esta actuación?"><Trash2 className="size-3.5" /></ActionButton>}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

async function AgendaTab({ ctx, id, actions }: any) {
  const [deadlines, events] = await ctx.db(async (tx: any) => [await listDeadlines(tx, { matter: id }), await listEvents(tx, { matter: id })]);
  return (
    <div className="space-y-6">
      <Card><CardHeader title="Términos procesales" subtitle="Semáforo según los umbrales configurados de la organización" actions={actions} />
        <DeadlineTable items={deadlines} settings={ctx.org.settings} canEdit={ctx.can("proceedings.manage")} canDelete={ctx.can("records.delete")} /></Card>
      <Card><CardHeader title="Eventos y audiencias" /><EventList items={events} /></Card>
    </div>
  );
}

async function TasksTab({ ctx, id, action }: any) {
  const tasks = await ctx.db((tx: any) => listTasks(tx, { matter: id }));
  return <Card><CardHeader title="Tareas del expediente" actions={action} /><TaskTable items={tasks} canEdit={ctx.can("tasks.manage")} /></Card>;
}

async function DocsTab({ ctx, id, action }: any) {
  const docs = await ctx.db((tx: any) => listDocuments(tx, { matter: id }));
  return <Card><CardHeader title="Documentos del expediente" actions={action} /><DocumentTable items={docs} /></Card>;
}

async function FinanceTab({ ctx, id, m, membersOpts }: any) {
  const f = await financeForMatter(ctx, id);
  const can = ctx.can("finance.manage");
  const agOpts = f.agreements.filter((a: any) => a.status === "vigente").map((a: any) => ({
    id: a.id, label: `${a.description} (${money(a.agreed_amount)})`,
    installments: (a.installments ?? []).filter((q: any) => q.paid < q.amount).map((q: any) => ({ id: q.id, label: `Cuota ${q.number} · ${q.due_date} · ${money(q.amount - q.paid)} pendiente` })),
  }));
  const invOpts = f.invoices.filter((i: any) => i.status === "emitida" && i.paid < i.amount).map((i: any) => [i.id, `${i.code} · ${money(i.amount - i.paid)} pendiente`] as [string, string]);
  return (
    <div className="space-y-6">
      <FinanceCards f={f.summary} />
      {can && <div className="flex flex-wrap gap-2">
        <Modal title="Honorarios pactados" size="lg" trigger={<><Plus className="size-4" />Honorarios pactados</>}><FeeForm action={createFeeAction} matterId={id} /></Modal>
        <Modal title="Registrar ingreso" size="lg" triggerVariant="secondary" trigger="Registrar ingreso"><IncomeForm action={createIncomeAction} matterId={id} agreements={agOpts} invoices={invOpts} /></Modal>
        <Modal title="Registrar gasto" size="lg" triggerVariant="secondary" trigger="Registrar gasto"><ExpenseForm action={createExpenseAction} matterId={id} members={membersOpts} /></Modal>
        <Modal title="Cuenta de cobro" size="lg" triggerVariant="secondary" trigger="Cuenta de cobro"><InvoiceForm action={createInvoiceAction} matterId={id} agreements={agOpts} /></Modal>
      </div>}
      <Card><CardHeader title="Honorarios pactados y plan de pagos" />
        {f.agreements.length === 0 ? <EmptyState title="Sin acuerdos de honorarios" /> : (
          <div className="divide-y divide-slate-100">{f.agreements.map((a: any) => (
            <div key={a.id} className="px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-medium">{a.description} <Badge>{label(FEE_TYPES, a.fee_type)}</Badge> {a.status !== "vigente" && <Badge tone="zinc">{a.status}</Badge>}</p>
                <p className="text-sm tabular-nums">Pactado {money(a.agreed_amount)} · Recaudado <span className="text-emerald-700">{money(a.paid)}</span> · Saldo <span className="font-semibold text-amber-700">{money(a.agreed_amount - a.paid)}</span></p>
              </div>
              {a.installments?.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{a.installments.map((q: any) => {
                const paid = q.paid >= q.amount; const late = !paid && q.due_date < new Date().toISOString().slice(0, 10);
                return <span key={q.id} className={`rounded-md border px-2 py-1 text-xs ${paid ? "border-emerald-200 bg-emerald-50 text-emerald-800" : late ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 text-slate-600"}`}>
                  Cuota {q.number} · {date(q.due_date)} · {money(q.amount)}{q.paid > 0 && !paid ? ` (abonado ${money(q.paid)})` : ""}{paid ? " ✓" : late ? " · vencida" : ""}</span>;
              })}</div>}
            </div>))}</div>)}
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Ingresos recibidos" />
          {f.incomes.length === 0 ? <EmptyState title="Sin ingresos" /> : <Table><THead><th className="th">Fecha</th><th className="th">Concepto</th><th className="th">Tipo</th><th className="th text-right">Valor</th></THead>
            <TBody>{f.incomes.map((i: any) => <tr key={i.id} className={i.status === "anulado" ? "opacity-50 line-through" : ""}><td className="td whitespace-nowrap">{date(i.received_on)}</td><td className="td">{i.concept}<div className="text-xs text-slate-500">{label(PAYMENT_METHODS, i.payment_method)}{i.receipt_document_id && <> · <Link className="link" href={`/documentos/${i.receipt_document_id}`}>comprobante</Link></>}</div></td><td className="td text-xs">{label(INCOME_KINDS, i.kind)}</td><td className="td text-right tabular-nums">{money(i.amount)}</td></tr>)}</TBody></Table>}
        </Card>
        <Card><CardHeader title="Gastos" />
          {f.expenses.length === 0 ? <EmptyState title="Sin gastos" /> : <Table><THead><th className="th">Fecha</th><th className="th">Concepto</th><th className="th">Estado</th><th className="th text-right">Valor</th></THead>
            <TBody>{f.expenses.map((e: any) => <tr key={e.id}><td className="td whitespace-nowrap">{date(e.spent_on)}</td><td className="td">{e.concept}<div className="text-xs text-slate-500">{label(EXPENSE_CATEGORIES, e.category)}{e.reimbursable && " · reembolsable"}</div></td><td className="td"><Badge tone={e.status === "pagado" ? "green" : e.status === "pendiente" ? "amber" : "zinc"}>{label(EXPENSE_STATUSES, e.status)}</Badge></td><td className="td text-right tabular-nums">{money(e.amount)}</td></tr>)}</TBody></Table>}
        </Card>
      </div>
    </div>
  );
}

async function HistoryTab({ ctx, id }: any) {
  const h = await ctx.db((tx: any) => matterHistory(tx, id));
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card><CardHeader title="Historial de estados" />
        <ol className="divide-y divide-slate-100">{h.status.map((s: any) => (
          <li key={s.id} className="px-5 py-3 text-sm"><p>{s.from_status_name ? <>{s.from_status_name} → </> : "Creado en "}<b>{s.to_status_name}</b></p>
            <p className="text-xs text-slate-500">{dateTime(s.changed_at)} · {s.full_name ?? "Sistema"}</p>{s.note && <p className="mt-1 text-xs italic text-slate-600">{s.note}</p>}</li>))}</ol>
      </Card>
      <Card className="lg:col-span-2"><CardHeader title="Registro de auditoría" subtitle="Todas las operaciones sobre el expediente y sus registros vinculados" /><ActivityList items={h.audit} /></Card>
    </div>
  );
}
