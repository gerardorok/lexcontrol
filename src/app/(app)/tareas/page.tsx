import Link from "next/link";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listTasks } from "@/server/legal";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Card, PageHeader } from "@/components/ui";
import { FilterBar, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { TaskForm } from "@/components/forms/legal-forms";
import { TaskTable } from "@/components/legal";
import { Kanban } from "@/components/kanban";
import { createTaskAction } from "@/actions/tasks";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { addDays, dayOfWeek, isValidISO, todayBogota } from "@/lib/terms/dates";
import { cn } from "@/lib/cn";
export const metadata = { title: "Tareas" };

const VIEWS = [["mias", "Mis tareas"], ["equipo", "Tareas del equipo"], ["vencidas", "Vencidas"], ["lista", "Lista completa"], ["kanban", "Kanban"], ["calendario", "Calendario"]] as const;

export default async function TasksPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const team = ctx.can("tasks.view_team");
  const view = (VIEWS.some(([k]) => k === sp.view) ? sp.view : "mias") as string;
  const today = todayBogota();
  // Sin permiso de equipo, solo se ven las tareas propias.
  const responsible = !team || view === "mias" ? ctx.user.id : sp.responsible;
  const month = sp.m && isValidISO(`${sp.m}-01`) ? sp.m : today.slice(0, 7);
  const calFrom = (() => { const f = `${month}-01`; return addDays(f, -((dayOfWeek(f) + 6) % 7)); })();
  const { tasks, opts } = await ctx.db(async (tx) => ({
    tasks: await listTasks(tx, {
      responsible, status: sp.status, priority: sp.priority, q: sp.q,
      open: view === "mias" || view === "equipo" ? (sp.status ? undefined : "1") : undefined,
      overdue: view === "vencidas" ? "1" : undefined,
      from: view === "calendario" ? calFrom : undefined, to: view === "calendario" ? addDays(calFrom, 41) : undefined,
    }),
    opts: { ...(await pickers(tx, ["matters", "cases"])), members: memberOptions(await members(tx)) },
  }));
  const canEdit = ctx.can("tasks.manage");
  return (
    <>
      <PageHeader title="Tareas" subtitle="Tareas generales del despacho y tareas vinculadas a expedientes"
        actions={canEdit && <Modal title="Nueva tarea" trigger={<><Plus className="size-4" />Nueva tarea</>}><TaskForm action={createTaskAction} matters={opts.matters} cases={opts.cases} members={opts.members} /></Modal>} />
      <div className="no-print mb-4 flex gap-1 overflow-x-auto border-b border-slate-200">
        {VIEWS.filter(([k]) => team || !["equipo"].includes(k)).map(([k, l]) => (
          <Link key={k} href={`/tareas?view=${k}`} className={cn("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", view === k ? "border-navy-600 text-navy-700" : "border-transparent text-slate-500 hover:text-slate-700")}>{l}</Link>
        ))}
      </div>
      <Card>
        {view !== "calendario" && (
          <FilterBar placeholder="Buscar tarea…">
            {view !== "kanban" && <FilterSelect name="status" placeholder="Estado" options={TASK_STATUSES} />}
            <FilterSelect name="priority" placeholder="Prioridad" options={PRIORITIES} />
            {team && view !== "mias" && <FilterSelect name="responsible" placeholder="Responsable" options={opts.members} />}
          </FilterBar>
        )}
        {view === "kanban" ? <Kanban tasks={tasks} canEdit={canEdit} today={today} /> :
         view === "calendario" ? <TaskCalendar tasks={tasks} from={calFrom} month={month} today={today} /> :
         <TaskTable items={tasks} showMatter canEdit={canEdit} />}
      </Card>
    </>
  );
}

function TaskCalendar({ tasks, from, month, today }: { tasks: any[]; from: string; month: string; today: string }) {
  const [y, m] = month.split("-").map(Number);
  const nav = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
  return (
    <div className="overflow-x-auto">
      <div className="flex items-center gap-2 border-b border-slate-100 p-3 text-sm">
        <Link className="link" href={`/tareas?view=calendario&m=${nav(-1)}`}>← Anterior</Link>
        <span className="font-semibold capitalize">{new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)))}</span>
        <Link className="link" href={`/tareas?view=calendario&m=${nav(1)}`}>Siguiente →</Link>
      </div>
      <div className="grid min-w-[700px] grid-cols-7">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div key={d} className="border-b border-slate-100 bg-slate-50 py-2 text-center text-[11px] font-semibold uppercase text-slate-500">{d}</div>)}
        {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((d) => {
          const its = tasks.filter((t) => t.due_date === d);
          return (
            <div key={d} className={cn("min-h-24 border-b border-r border-slate-100 p-1.5", d.slice(0, 7) !== month && "bg-slate-50/60")}>
              <span className={cn("text-xs", d === today ? "rounded-full bg-navy-700 px-1.5 font-semibold text-white" : "text-slate-500")}>{Number(d.slice(8))}</span>
              {its.map((t) => <Link key={t.id} href={`/tareas/${t.id}`} className={cn("mt-1 block truncate rounded px-1 text-[11px]", t.status === "completada" ? "bg-emerald-50 text-emerald-800 line-through" : d < today ? "bg-rose-50 text-rose-800" : "bg-sky-50 text-sky-800")}>{t.title}</Link>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
