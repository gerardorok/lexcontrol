import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, CalendarDays, Download } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listDeadlines, listEvents } from "@/server/legal";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Card, PageHeader, btn } from "@/components/ui";
import { FilterBar, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { EventForm } from "@/components/forms/legal-forms";
import { createEventAction } from "@/actions/events";
import { EVENT_CATEGORIES } from "@/lib/constants";
import { addDays, dayOfWeek, isValidISO, todayBogota } from "@/lib/terms/dates";
import { bogotaParts, bogotaToUTC, date, time } from "@/lib/format";
import { cn } from "@/lib/cn";
export const metadata = { title: "Agenda" };

type View = "mes" | "semana" | "dia";
const CAT_CLS: Record<string, string> = {
  audiencia: "bg-violet-50 text-violet-800 border-violet-200", vencimiento: "bg-rose-50 text-rose-800 border-rose-200",
  compromiso: "bg-sky-50 text-sky-800 border-sky-200", recordatorio: "bg-slate-100 text-slate-700 border-slate-200",
  termino: "bg-rose-50 text-rose-800 border-rose-300", termino_pc: "bg-amber-50 text-amber-900 border-amber-300 border-dashed",
};
interface Item { id: string; href: string; title: string; day: string; time?: string; cat: string; sub?: string }

export default async function AgendaPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const view: View = (["mes", "semana", "dia"].includes(sp.view ?? "") ? sp.view : "mes") as View;
  const anchor = sp.d && isValidISO(sp.d) ? sp.d : todayBogota();
  let from: string, to: string;
  if (view === "mes") {
    const first = anchor.slice(0, 8) + "01";
    from = addDays(first, -((dayOfWeek(first) + 6) % 7));
    to = addDays(from, 42);
  } else if (view === "semana") {
    from = addDays(anchor, -((dayOfWeek(anchor) + 6) % 7)); to = addDays(from, 7);
  } else { from = anchor; to = addDays(anchor, 1); }

  const { events, deadlines, opts } = await ctx.db(async (tx) => ({
    events: await listEvents(tx, { from: bogotaToUTC(from).toISOString(), to: bogotaToUTC(to).toISOString(), category: sp.category, responsible: sp.responsible }),
    deadlines: !sp.category || sp.category === "vencimiento" ? await listDeadlines(tx, { open: "1", from, to: addDays(to, -1), responsible: sp.responsible }) : [],
    opts: { ...(await pickers(tx, ["matters"])), members: memberOptions(await members(tx)) },
  }));
  const items: Item[] = [
    ...events.map((e) => ({ id: e.id, href: `/agenda/${e.id}`, title: e.title, day: bogotaParts(e.starts_at).date, time: e.all_day ? undefined : time(e.starts_at), cat: e.category, sub: e.matter_code })),
    ...deadlines.map((d) => ({ id: d.id, href: `/expedientes/${d.matter_id}?tab=agenda`, title: `${d.status === "por_confirmar" ? "⚠ " : ""}Vence: ${d.title}`, day: d.due_date ?? d.computed_due_date, cat: d.status === "por_confirmar" ? "termino_pc" : "termino", sub: d.matter_code })),
  ];
  const byDay = (d: string) => items.filter((i) => i.day === d).sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  const step = view === "mes" ? null : view === "semana" ? 7 : 1;
  const prev = step ? addDays(anchor, -step) : shiftMonth(anchor, -1);
  const next = step ? addDays(anchor, step) : shiftMonth(anchor, 1);
  const q = (o: Record<string, string>) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v) as [string, string][]), ...o })}`;
  const today = todayBogota();
  const title = view === "mes" ? date(anchor, { month: "long", year: "numeric" }) : view === "semana" ? `${date(from, { day: "numeric", month: "short" })} – ${date(addDays(to, -1), { day: "numeric", month: "short", year: "numeric" })}` : date(anchor, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <>
      <PageHeader title="Agenda jurídica" subtitle="Audiencias, vencimientos procesales, compromisos y recordatorios"
        actions={<>
          <a href="/api/agenda/ics" className={btn("secondary")} title="Exportar a Google Calendar / Outlook (archivo .ics)"><Download className="size-4" />Exportar .ics</a>
          {ctx.can("agenda.manage") && <Modal title="Nuevo evento" size="lg" trigger={<><Plus className="size-4" />Nuevo evento</>}><EventForm action={createEventAction} matters={opts.matters} members={opts.members} defaults={{ date: anchor }} /></Modal>}
        </>} />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <Link href={q({ d: prev })} className={btn("secondary", "sm")} aria-label="Anterior"><ChevronLeft className="size-4" /></Link>
          <Link href={q({ d: today })} className={btn("secondary", "sm")}>Hoy</Link>
          <Link href={q({ d: next })} className={btn("secondary", "sm")} aria-label="Siguiente"><ChevronRight className="size-4" /></Link>
          <h2 className="ml-2 text-base font-semibold capitalize text-slate-800">{title}</h2>
          <div className="ml-auto flex rounded-lg border border-slate-200 p-0.5 text-sm">
            {(["dia", "semana", "mes"] as View[]).map((v) => <Link key={v} href={q({ view: v })} className={cn("rounded-md px-3 py-1", view === v ? "bg-navy-700 text-white" : "text-slate-600 hover:bg-slate-100")}>{{ dia: "Día", semana: "Semana", mes: "Mes" }[v]}</Link>)}
          </div>
        </div>
        <FilterBar search={false}>
          <FilterSelect name="category" placeholder="Todas las categorías" options={EVENT_CATEGORIES} />
          <FilterSelect name="responsible" placeholder="Todos los responsables" options={opts.members} />
          <span className="flex flex-wrap gap-2 text-[11px] text-slate-500">
            {[["audiencia", "Audiencia"], ["termino", "Vencimiento confirmado"], ["termino_pc", "Vencimiento por confirmar"], ["compromiso", "Compromiso"], ["recordatorio", "Recordatorio"]].map(([k, l]) => <span key={k} className={cn("rounded border px-1.5", CAT_CLS[k])}>{l}</span>)}
          </span>
        </FilterBar>
        {view === "mes" ? (
          <div className="overflow-x-auto">
            <div className="grid min-w-[700px] grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div key={d} className="py-2">{d}</div>)}
            </div>
            <div className="grid min-w-[700px] grid-cols-7">
              {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((d) => {
                const its = byDay(d);
                const other = d.slice(0, 7) !== anchor.slice(0, 7);
                return (
                  <div key={d} className={cn("min-h-28 border-b border-r border-slate-100 p-1.5", other && "bg-slate-50/60", [5, 6].includes((dayOfWeek(d) + 6) % 7) && "bg-slate-50/40")}>
                    <Link href={q({ view: "dia", d })} className={cn("mb-1 inline-flex size-6 items-center justify-center rounded-full text-xs", d === today ? "bg-navy-700 font-semibold text-white" : other ? "text-slate-400" : "text-slate-700 hover:bg-slate-100")}>{Number(d.slice(8))}</Link>
                    <div className="space-y-1">
                      {its.slice(0, 3).map((i) => <Link key={i.id + i.cat} href={i.href} className={cn("block truncate rounded border px-1.5 py-0.5 text-[11px]", CAT_CLS[i.cat])} title={i.title}>{i.time && <b className="mr-1">{i.time}</b>}{i.title}</Link>)}
                      {its.length > 3 && <Link href={q({ view: "dia", d })} className="block px-1 text-[11px] text-slate-500 hover:underline">+{its.length - 3} más</Link>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className={cn("grid divide-slate-100", view === "semana" ? "md:grid-cols-7 md:divide-x" : "")}>
            {Array.from({ length: view === "semana" ? 7 : 1 }, (_, i) => addDays(from, i)).map((d) => {
              const its = byDay(d);
              return (
                <div key={d} className="min-h-40 border-b border-slate-100 p-3">
                  <p className={cn("mb-2 text-xs font-semibold uppercase tracking-wide", d === today ? "text-navy-700" : "text-slate-500")}>{date(d, { weekday: "short", day: "numeric", month: "short" })}</p>
                  {its.length === 0 ? <p className="text-xs text-slate-400">Sin actividades</p> : (
                    <div className="space-y-1.5">{its.map((i) => (
                      <Link key={i.id + i.cat} href={i.href} className={cn("block rounded-md border px-2 py-1.5 text-xs", CAT_CLS[i.cat])}>
                        <span className="font-semibold">{i.time ?? "Todo el día"}</span><span className="block">{i.title}</span>{i.sub && <span className="block font-mono opacity-70">{i.sub}</span>}
                      </Link>))}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"><CalendarDays className="size-3.5" />La exportación .ics permite importar la agenda en Google Calendar u Outlook. La sincronización automática bidireccional es una integración futura y aún no está implementada.</p>
    </>
  );
}
function shiftMonth(d: string, n: number) {
  const [y, m] = d.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1 + n, 1));
  return x.toISOString().slice(0, 10);
}
