import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, Pencil, Trash2, Paperclip } from "lucide-react";
import { requireContext } from "@/lib/context";
import { one } from "@/lib/db";
import { listDocuments } from "@/server/legal";
import { members, memberOptions, pickers } from "@/server/common";
import { Badge, Card, CardHeader, DL, PageHeader } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { DocumentForm, TaskForm } from "@/components/forms/legal-forms";
import { DocumentTable } from "@/components/legal";
import { deleteTaskAction, setTaskStatusAction, taskToEventAction, updateTaskAction } from "@/actions/tasks";
import { uploadDocumentAction } from "@/actions/documents";
import { PRIORITIES, TASK_STATUSES, label } from "@/lib/constants";
import { date, dateTime } from "@/lib/format";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, docs, opts } = await ctx.db(async (tx) => ({
    t: await one<any>(tx, `SELECT t.*, m.code AS matter_code, k.code AS case_code, k.title AS case_title, u.full_name AS responsible_name, cu.full_name AS created_by_name,
        (SELECT id FROM events e WHERE e.task_id = t.id AND e.deleted_at IS NULL LIMIT 1) AS event_id
      FROM tasks t LEFT JOIN matters m ON m.id = t.matter_id LEFT JOIN cases k ON k.id = t.case_id LEFT JOIN users u ON u.id = t.responsible_id LEFT JOIN users cu ON cu.id = t.created_by
      WHERE t.id = $1 AND t.deleted_at IS NULL AND app_can_see_matter(t.matter_id)`, [id]),
    docs: ctx.can("documents.view") ? await listDocuments(tx, { task: id }) : [],
    opts: { ...(await pickers(tx, ["matters", "cases"])), members: memberOptions(await members(tx)) },
  }));
  if (!t) notFound();
  if (!ctx.can("tasks.view_team") && t.responsible_id !== ctx.user.id && t.created_by !== ctx.user.id) notFound();
  const can = ctx.can("tasks.manage");
  const next: Record<string, [string, string][]> = { pendiente: [["en_proceso", "Iniciar"]], en_proceso: [["en_revision", "Enviar a revisión"], ["completada", "Completar"]], en_revision: [["completada", "Aprobar y completar"], ["en_proceso", "Devolver"]], completada: [["en_proceso", "Reabrir"]], cancelada: [["pendiente", "Reactivar"]] };
  return (
    <>
      <PageHeader crumbs={[{ href: "/tareas", label: "Tareas" }, { label: t.code }]} title={t.title}
        subtitle={<>{t.code} · <Badge tone={{ completada: "green", cancelada: "zinc", en_revision: "violet", en_proceso: "blue", pendiente: "amber" }[t.status as string]}>{label(TASK_STATUSES, t.status)}</Badge> <Badge tone={t.priority === "critica" ? "red" : t.priority === "alta" ? "amber" : "slate"}>{label(PRIORITIES, t.priority)}</Badge></>}
        actions={can && <>
          {next[t.status]?.map(([s, l]) => <ActionButton key={s} action={setTaskStatusAction} fields={{ id, status: s }} size="md" variant={s === "completada" ? "primary" : "secondary"}>{l}</ActionButton>)}
          {!t.event_id && t.due_date && ctx.can("agenda.manage") && <ActionButton action={taskToEventAction} fields={{ id }} size="md" title="Crear evento en la agenda en la fecha límite"><CalendarPlus className="size-4" />A la agenda</ActionButton>}
          <Modal title="Editar tarea" triggerVariant="ghost" trigger={<Pencil className="size-4" />}><TaskForm action={updateTaskAction.bind(null, id)} matters={opts.matters} cases={opts.cases} members={opts.members} defaults={t} /></Modal>
          {ctx.can("records.delete") && <ActionButton action={deleteTaskAction} fields={{ id, _back: "/tareas" }} variant="ghost" size="md" confirm="¿Eliminar esta tarea?"><Trash2 className="size-4" /></ActionButton>}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <DL items={[
            ["Responsable", t.responsible_name], ["Fecha límite", t.due_date && date(t.due_date)],
            ["Expediente", t.matter_code && <Link key="m" className="link font-mono" href={`/expedientes/${t.matter_id}`}>{t.matter_code}</Link>],
            ["Caso", t.case_code && <Link key="c" className="link" href={`/casos/${t.case_id}`}>{t.case_code} · {t.case_title}</Link>],
            ["Creada", `${dateTime(t.created_at)} por ${t.created_by_name ?? "—"}`], ["Completada", t.completed_at && dateTime(t.completed_at)],
            ["Evento en agenda", t.event_id && <Link key="e" className="link" href={`/agenda/${t.event_id}`}>Ver evento</Link>],
          ]} />
          {t.description && <div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-medium text-slate-500">Descripción</p><p className="mt-1 whitespace-pre-wrap text-sm">{t.description}</p></div>}
          {t.notes && <div className="mt-4"><p className="text-xs font-medium text-slate-500">Observaciones</p><p className="mt-1 whitespace-pre-wrap text-sm">{t.notes}</p></div>}
        </Card>
        {ctx.can("documents.view") && (
          <Card className="lg:col-span-3">
            <CardHeader title="Archivos adjuntos" actions={ctx.can("documents.manage") && <Modal title="Adjuntar archivo" triggerVariant="secondary" trigger={<><Paperclip className="size-4" />Adjuntar</>}><DocumentForm action={uploadDocumentAction} defaults={{ task_id: id, title: t.title }} /></Modal>} />
            <DocumentTable items={docs} />
          </Card>
        )}
      </div>
    </>
  );
}
