import Link from "next/link";
import { CheckCircle2, Download, Eye, Video, MapPin } from "lucide-react";
import { Badge, EmptyState, Table, TBody, THead } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { ConfirmDeadlineForm } from "@/components/forms/deadline-form";
import { confirmDeadlineAction, deleteDeadlineAction, setDeadlineStatusAction } from "@/actions/deadlines";
import { setTaskStatusAction } from "@/actions/tasks";
import { COUNT_TYPES, DEADLINE_STATUSES, DOC_CATEGORIES, EVENT_CATEGORIES, EVENT_STATUSES, PRIORITIES, TASK_STATUSES, UNITS, label } from "@/lib/constants";
import { date, dateTime, time } from "@/lib/format";
import { diffDays, todayBogota } from "@/lib/terms/dates";
import { trafficLight, type Light as LightT } from "@/lib/terms/engine";
import type { OrgSettings } from "@/lib/context";

const lightCls: Record<LightT, string> = { verde: "bg-emerald-500", amarillo: "bg-amber-400", rojo: "bg-rose-600", gris: "bg-slate-300" };
export function Light({ light }: { light: LightT }) {
  return <span className={`inline-block size-2.5 shrink-0 rounded-full ${lightCls[light]}`} title={`Semáforo: ${light}`} />;
}

export function deadlineLight(d: { due_date: string | null; computed_due_date: string | null; status: string }, s: OrgSettings) {
  if (d.status === "cumplido" || d.status === "cancelado") return { light: "gris" as LightT, days: null };
  const eff = d.due_date ?? d.computed_due_date;
  const days = eff ? diffDays(todayBogota(), eff) : null;
  return { light: trafficLight(days, s.term_warning_days, s.term_critical_days), days };
}
export function daysText(days: number | null) {
  if (days === null) return "";
  if (days < 0) return `Vencido hace ${-days} día${days === -1 ? "" : "s"}`;
  if (days === 0) return "Vence hoy";
  return `Faltan ${days} día${days === 1 ? "" : "s"}`;
}

export function DeadlineTable({ items, settings, canEdit, canDelete, showMatter }: { items: any[]; settings: OrgSettings; canEdit: boolean; canDelete: boolean; showMatter?: boolean }) {
  if (!items.length) return <EmptyState title="Sin términos registrados" />;
  return (
    <Table>
      <THead>
        <th className="th w-8"></th><th className="th">Término</th>{showMatter && <th className="th">Expediente</th>}
        <th className="th">Cómputo</th><th className="th">Vencimiento</th><th className="th">Estado</th><th className="th">Responsable</th><th className="th"></th>
      </THead>
      <TBody>
        {items.map((d) => {
          const { light, days } = deadlineLight(d, settings);
          const eff = d.due_date ?? d.computed_due_date;
          return (
            <tr key={d.id} className={d.status === "por_confirmar" ? "bg-amber-50/40" : ""}>
              <td className="td"><Light light={light} /></td>
              <td className="td"><span className="font-medium text-slate-800">{d.title}</span>
                <div className="text-xs text-slate-500">{d.legal_basis ?? "Sin fundamento registrado"}</div></td>
              {showMatter && <td className="td"><Link className="link font-mono text-xs" href={`/expedientes/${d.matter_id}?tab=agenda`}>{d.matter_code}</Link></td>}
              <td className="td whitespace-nowrap text-xs">{d.duration} {label(UNITS, d.unit).toLowerCase()} · {label(COUNT_TYPES, d.count_type).toLowerCase()}<div className="text-slate-500">desde {date(d.start_date)}</div></td>
              <td className="td whitespace-nowrap">
                <span className="font-medium">{date(eff)}</span>
                {d.status === "por_confirmar" && <div className="text-xs font-medium text-amber-700">Sugerida · sin confirmar</div>}
                {d.status === "confirmado" && d.computed_due_date && d.due_date !== d.computed_due_date && <div className="text-xs text-slate-500">Cálculo: {date(d.computed_due_date)}</div>}
                <div className="text-xs text-slate-500">{daysText(days)}</div>
              </td>
              <td className="td"><Badge tone={{ por_confirmar: "amber", confirmado: "blue", cumplido: "green", cancelado: "zinc" }[d.status as string]}>{label(DEADLINE_STATUSES, d.status)}</Badge></td>
              <td className="td text-xs">{d.responsible_name ?? "—"}</td>
              <td className="td">
                <div className="flex flex-wrap justify-end gap-1">
                  {canEdit && d.status === "por_confirmar" && (
                    <Modal title="Confirmar vencimiento" size="sm" triggerVariant="primary" trigger="Confirmar" triggerClassName="!px-2.5 !py-1.5 !text-xs">
                      <ConfirmDeadlineForm id={d.id} suggested={d.computed_due_date} action={confirmDeadlineAction} />
                    </Modal>
                  )}
                  {canEdit && d.status === "confirmado" && <ActionButton action={setDeadlineStatusAction} fields={{ id: d.id, status: "cumplido" }} title="Marcar como cumplido"><CheckCircle2 className="size-3.5" />Cumplido</ActionButton>}
                  {canEdit && d.status === "cumplido" && <ActionButton action={setDeadlineStatusAction} fields={{ id: d.id, status: "confirmado" }} variant="ghost">Reabrir</ActionButton>}
                  {d.calc_trace && <TraceModal d={d} />}
                  {canDelete && <ActionButton action={deleteDeadlineAction} fields={{ id: d.id }} variant="ghost" confirm="¿Eliminar este término?">Eliminar</ActionButton>}
                </div>
              </td>
            </tr>
          );
        })}
      </TBody>
    </Table>
  );
}

function TraceModal({ d }: { d: any }) {
  const t = d.calc_trace;
  return (
    <Modal title="Trazabilidad del cálculo" size="md" triggerVariant="ghost" trigger={<Eye className="size-3.5" />} triggerClassName="!px-2 !py-1.5">
      <div className="space-y-3 text-sm">
        <p>Fecha sugerida por el sistema: <b>{date(t.dueDate)}</b>{d.due_date && <> · Fecha confirmada: <b>{date(d.due_date)}</b></>}</p>
        <ul className="list-disc pl-5 text-slate-600">{(t.explanation ?? []).map((e: string, i: number) => <li key={i}>{e}</li>)}</ul>
        {(t.skipped ?? []).length > 0 && <details><summary className="cursor-pointer text-slate-600">Días no computados ({t.skipped.length})</summary>
          <ul className="mt-1 max-h-40 overflow-y-auto text-xs">{t.skipped.map((s: any, i: number) => <li key={i}><span className="font-mono">{s.date}</span> — {s.reason}</li>)}</ul></details>}
        <ul className="space-y-1 text-xs text-amber-900">{(t.warnings ?? []).map((w: string, i: number) => <li key={i}>⚠ {w}</li>)}</ul>
        <p className="text-xs text-slate-500">Calculado el {dateTime(t.calculated_at)}{d.confirmed_at && <> · confirmado el {dateTime(d.confirmed_at)}</>}</p>
      </div>
    </Modal>
  );
}

export function EventList({ items, showMatter }: { items: any[]; showMatter?: boolean }) {
  if (!items.length) return <EmptyState title="Sin eventos" />;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((e) => (
        <li key={e.id} className="flex gap-4 px-5 py-3">
          <div className="w-16 shrink-0 text-center">
            <p className="text-[11px] uppercase text-slate-500">{date(e.starts_at, { month: "short" })}</p>
            <p className="text-xl font-semibold leading-tight text-slate-800">{date(e.starts_at, { day: "2-digit" })}</p>
            <p className="text-[11px] text-slate-500">{e.all_day ? "Todo el día" : time(e.starts_at)}</p>
          </div>
          <div className="min-w-0 flex-1">
            <Link href={`/agenda/${e.id}`} className="link">{e.title}</Link>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <Badge tone={{ audiencia: "violet", vencimiento: "red", compromiso: "blue", recordatorio: "slate" }[e.category as string]}>{label(EVENT_CATEGORIES, e.category)}</Badge>
              {e.status !== "programado" && <Badge>{label(EVENT_STATUSES, e.status)}</Badge>}
              {showMatter && e.matter_code && <Link href={`/expedientes/${e.matter_id}`} className="font-mono hover:underline">{e.matter_code}</Link>}
              {e.location && <span className="inline-flex items-center gap-0.5"><MapPin className="size-3" />{e.location}</span>}
              {e.virtual_link && <a href={e.virtual_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-navy-600 hover:underline"><Video className="size-3" />Enlace virtual</a>}
              {e.responsible_name && <span>· {e.responsible_name}</span>}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TaskTable({ items, showMatter, canEdit }: { items: any[]; showMatter?: boolean; canEdit: boolean }) {
  if (!items.length) return <EmptyState title="Sin tareas" />;
  const today = todayBogota();
  return (
    <Table>
      <THead><th className="th">Código</th><th className="th">Tarea</th>{showMatter && <th className="th">Expediente</th>}<th className="th">Responsable</th><th className="th">Fecha límite</th><th className="th">Prioridad</th><th className="th">Estado</th>{canEdit && <th className="th"></th>}</THead>
      <TBody>
        {items.map((t) => {
          const overdue = t.due_date && t.due_date < today && !["completada", "cancelada"].includes(t.status);
          return (
            <tr key={t.id}>
              <td className="td font-mono text-xs">{t.code}</td>
              <td className="td"><Link className="link" href={`/tareas/${t.id}`}>{t.title}</Link></td>
              {showMatter && <td className="td">{t.matter_code ? <Link className="link font-mono text-xs" href={`/expedientes/${t.matter_id}`}>{t.matter_code}</Link> : <span className="text-xs text-slate-400">General</span>}</td>}
              <td className="td text-xs">{t.responsible_name ?? "—"}</td>
              <td className={`td whitespace-nowrap ${overdue ? "font-medium text-rose-700" : ""}`}>{t.due_date ? date(t.due_date) : "—"}{overdue && <div className="text-xs">Vencida</div>}</td>
              <td className="td"><Badge tone={t.priority === "critica" ? "red" : t.priority === "alta" ? "amber" : t.priority === "media" ? "blue" : "slate"}>{label(PRIORITIES, t.priority)}</Badge></td>
              <td className="td"><Badge tone={{ completada: "green", cancelada: "zinc", en_revision: "violet", en_proceso: "blue", pendiente: "amber" }[t.status as string]}>{label(TASK_STATUSES, t.status)}</Badge></td>
              {canEdit && <td className="td text-right">{!["completada", "cancelada"].includes(t.status) && <ActionButton action={setTaskStatusAction} fields={{ id: t.id, status: "completada" }} variant="ghost" title="Marcar completada"><CheckCircle2 className="size-4 text-emerald-600" /></ActionButton>}</td>}
            </tr>
          );
        })}
      </TBody>
    </Table>
  );
}

export function DocumentTable({ items, showLinks }: { items: any[]; showLinks?: boolean }) {
  if (!items.length) return <EmptyState title="Sin documentos" />;
  return (
    <Table>
      <THead><th className="th">Documento</th><th className="th">Clasificación</th>{showLinks && <th className="th">Vinculado a</th>}<th className="th">Versión</th><th className="th">Incorporado</th><th className="th"></th></THead>
      <TBody>
        {items.map((d) => (
          <tr key={d.id}>
            <td className="td"><Link className="link" href={`/documentos/${d.id}`}>{d.title}</Link><div className="text-xs text-slate-500">{d.original_name} · {fmtSize(d.size_bytes)}</div>
              {d.tags?.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{d.tags.map((t: string) => <Badge key={t} tone="slate">#{t}</Badge>)}</div>}</td>
            <td className="td">{label(DOC_CATEGORIES, d.category)}</td>
            {showLinks && <td className="td text-xs">{d.matter_code ? <Link className="link font-mono" href={`/expedientes/${d.matter_id}?tab=documentos`}>{d.matter_code}</Link> : d.client_name ?? "—"}</td>}
            <td className="td">v{d.current_version}</td>
            <td className="td whitespace-nowrap text-xs">{date(d.created_at)}<div className="text-slate-500">{d.created_by_name}</div></td>
            <td className="td"><div className="flex justify-end gap-2">
              {/^(application\/pdf|image\/)/.test(d.mime_type ?? "") && <a className="link text-xs" href={`/api/documentos/${d.id}?inline=1`} target="_blank" rel="noopener">Ver</a>}
              <a className="link inline-flex items-center gap-1 text-xs" href={`/api/documentos/${d.id}`}><Download className="size-3.5" />Descargar</a></div></td>
          </tr>
        ))}
      </TBody>
    </Table>
  );
}
export function fmtSize(b?: number | null) {
  if (!b) return "";
  return b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
}
