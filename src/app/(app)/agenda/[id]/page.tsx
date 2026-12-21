import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2, Video } from "lucide-react";
import { requireContext } from "@/lib/context";
import { one } from "@/lib/db";
import { members, memberOptions, pickers } from "@/server/common";
import { Badge, Card, DL, PageHeader } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { EventForm } from "@/components/forms/legal-forms";
import { deleteEventAction, setEventStatusAction, updateEventAction } from "@/actions/events";
import { EVENT_CATEGORIES, EVENT_STATUSES, PRIORITIES, label } from "@/lib/constants";
import { bogotaParts, dateTime, time } from "@/lib/format";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { e, opts } = await ctx.db(async (tx) => ({
    e: await one<any>(tx, `SELECT e.*, m.code AS matter_code, u.full_name AS responsible_name, t.code AS task_code, cu.full_name AS created_by_name
      FROM events e LEFT JOIN matters m ON m.id = e.matter_id LEFT JOIN users u ON u.id = e.responsible_id LEFT JOIN tasks t ON t.id = e.task_id LEFT JOIN users cu ON cu.id = e.created_by
      WHERE e.id = $1 AND e.deleted_at IS NULL AND app_can_see_matter(e.matter_id)`, [id]),
    opts: { ...(await pickers(tx, ["matters"])), members: memberOptions(await members(tx)) },
  }));
  if (!e) notFound();
  const s = bogotaParts(e.starts_at);
  const defaults = { ...e, date: s.date, start_time: s.time, end_time: e.ends_at && !e.all_day ? bogotaParts(e.ends_at).time : "" };
  const can = ctx.can("agenda.manage");
  return (
    <>
      <PageHeader crumbs={[{ href: "/agenda", label: "Agenda" }, { label: e.title }]} title={e.title}
        subtitle={<><Badge tone="violet">{label(EVENT_CATEGORIES, e.category)}</Badge> <Badge>{label(EVENT_STATUSES, e.status)}</Badge> <Badge tone={e.priority === "critica" ? "red" : e.priority === "alta" ? "amber" : "slate"}>Prioridad {label(PRIORITIES, e.priority).toLowerCase()}</Badge></>}
        actions={can && <>
          {e.status === "programado" && <ActionButton action={setEventStatusAction} fields={{ id, status: "realizado" }} size="md">Marcar realizado</ActionButton>}
          {e.status === "programado" && <ActionButton action={setEventStatusAction} fields={{ id, status: "aplazado" }} size="md" variant="ghost">Aplazado</ActionButton>}
          <Modal title="Editar evento" size="lg" triggerVariant="secondary" trigger={<><Pencil className="size-4" />Editar</>}><EventForm action={updateEventAction.bind(null, id)} matters={opts.matters} members={opts.members} defaults={defaults} /></Modal>
          {ctx.can("records.delete") && <ActionButton action={deleteEventAction} fields={{ id, _back: "/agenda" }} variant="ghost" size="md" confirm="¿Eliminar este evento?"><Trash2 className="size-4" /></ActionButton>}
        </>} />
      <Card className="max-w-3xl p-6">
        <DL items={[
          ["Fecha y hora", e.all_day ? `${dateTime(e.starts_at).split(",")[0]} · Todo el día` : `${dateTime(e.starts_at)}${e.ends_at ? ` – ${time(e.ends_at)}` : ""}`],
          ["Expediente", e.matter_code ? <Link key="m" className="link font-mono" href={`/expedientes/${e.matter_id}`}>{e.matter_code}</Link> : "General"],
          ["Responsable", e.responsible_name], ["Ubicación", e.location],
          ["Enlace virtual", e.virtual_link && <a key="v" className="link inline-flex items-center gap-1" href={e.virtual_link} target="_blank" rel="noopener noreferrer"><Video className="size-4" />Unirse</a>],
          ["Tarea relacionada", e.task_code && <Link key="t" className="link" href={`/tareas/${e.task_id}`}>{e.task_code}</Link>],
          ["Descripción", e.description], ["Observaciones", e.notes], ["Creado por", `${e.created_by_name ?? "—"} · ${dateTime(e.created_at)}`],
        ]} />
      </Card>
    </>
  );
}
