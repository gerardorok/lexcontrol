"use client";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setTaskStatusAction } from "@/actions/tasks";
import { cn } from "@/lib/cn";

const COLS = [["pendiente", "Pendiente"], ["en_proceso", "En proceso"], ["en_revision", "En revisión"], ["completada", "Completada"], ["cancelada", "Cancelada"]] as const;
const PRI: Record<string, string> = { critica: "border-l-rose-600", alta: "border-l-amber-500", media: "border-l-sky-500", baja: "border-l-slate-300" };

export function Kanban({ tasks, canEdit, today }: { tasks: any[]; canEdit: boolean; today: string }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [items, move] = useOptimistic(tasks, (s, { id, status }: { id: string; status: string }) => s.map((t) => (t.id === id ? { ...t, status } : t)));
  const drop = (id: string, status: string) => {
    start(async () => {
      move({ id, status });
      const fd = new FormData(); fd.set("id", id); fd.set("status", status);
      const r = await setTaskStatusAction({ ok: false }, fd);
      if (!r.ok) alert(r.error);
      router.refresh();
    });
  };
  return (
    <div className="grid gap-3 overflow-x-auto p-3 md:grid-cols-5">
      {COLS.map(([k, l]) => {
        const col = items.filter((t) => t.status === k);
        return (
          <div key={k} data-status={k} aria-label={`Columna ${l}`} className="min-w-56 rounded-lg bg-slate-50 p-2"
            onDragOver={(e) => canEdit && e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData("text/plain"); if (id) drop(id, k); }}>
            <p className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{l}<span className="rounded-full bg-white px-1.5 text-[10px]">{col.length}</span></p>
            <div className="min-h-16 space-y-2">
              {col.map((t) => {
                const overdue = t.due_date && t.due_date < today && !["completada", "cancelada"].includes(t.status);
                return (
                  <div key={t.id} draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                    className={cn("rounded-md border border-l-4 border-slate-200 bg-white p-2.5 shadow-xs", PRI[t.priority], canEdit && "cursor-grab active:cursor-grabbing")}>
                    <Link href={`/tareas/${t.id}`} className="text-sm font-medium text-slate-800 hover:text-navy-700">{t.title}</Link>
                    <p className="mt-1 text-[11px] text-slate-500">{t.code}{t.matter_code && ` · ${t.matter_code}`}</p>
                    <p className={cn("mt-0.5 text-[11px]", overdue ? "font-semibold text-rose-700" : "text-slate-500")}>{t.responsible_name}{t.due_date && ` · ${t.due_date}`}{overdue && " · vencida"}</p>
                    {canEdit && (
                      <select aria-label="Mover a" className="mt-2 w-full rounded border border-slate-200 bg-white px-1 py-0.5 text-[11px] md:hidden" value={t.status} onChange={(e) => drop(t.id, e.target.value)}>
                        {COLS.map(([v, lab]) => <option key={v} value={v}>{lab}</option>)}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
