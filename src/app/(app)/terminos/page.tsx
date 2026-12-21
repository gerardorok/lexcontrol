import { Plus } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listDeadlines, termRules } from "@/server/legal";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Alert, Card, PageHeader, StatCard } from "@/components/ui";
import { FilterBar, FilterDate, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { DeadlineForm } from "@/components/forms/deadline-form";
import { DeadlineTable, deadlineLight } from "@/components/legal";
import { DEADLINE_STATUSES } from "@/lib/constants";
export const metadata = { title: "Términos procesales" };

export default async function TermsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const open = !sp.status;
  const { items, all, opts } = await ctx.db(async (tx) => ({
    items: await listDeadlines(tx, { open: open ? "1" : undefined, status: sp.status, responsible: sp.responsible, from: sp.from, to: sp.to, q: sp.q }),
    all: await listDeadlines(tx, { open: "1" }),
    opts: { ...(await pickers(tx, ["matters"])), members: memberOptions(await members(tx)), rules: await termRules(tx) },
  }));
  const s = ctx.org.settings;
  const lights = all.map((d) => deadlineLight(d, s));
  const filtered = sp.light ? items.filter((d) => deadlineLight(d, s).light === sp.light) : items;
  return (
    <>
      <PageHeader title="Términos procesales" subtitle={`Semáforo: verde > ${s.term_warning_days} días · amarillo ≤ ${s.term_warning_days} · rojo ≤ ${s.term_critical_days} o vencido (configurable)`}
        actions={ctx.can("proceedings.manage") && <Modal title="Nuevo término procesal" size="lg" trigger={<><Plus className="size-4" />Nuevo término</>}><DeadlineForm matters={opts.matters} rules={opts.rules} members={opts.members} /></Modal>} />
      <Alert tone="blue">LEXCONTROL calcula fechas <b>sugeridas</b> según la regla, el tipo de conteo y el calendario de días no hábiles configurado. Ninguna fecha se considera definitiva hasta que un abogado la confirma.</Alert>
      <div className="my-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Críticos o vencidos" value={lights.filter((l) => l.light === "rojo").length} tone="red" href="/terminos?light=rojo" />
        <StatCard label="Próximos" value={lights.filter((l) => l.light === "amarillo").length} tone="amber" href="/terminos?light=amarillo" />
        <StatCard label="Con holgura" value={lights.filter((l) => l.light === "verde").length} tone="green" href="/terminos?light=verde" />
        <StatCard label="Por confirmar" value={all.filter((d) => d.status === "por_confirmar").length} tone="amber" href="/terminos?status=por_confirmar" />
      </div>
      <Card>
        <FilterBar placeholder="Título o expediente…">
          <FilterSelect name="status" placeholder="Abiertos (por confirmar y confirmados)" options={DEADLINE_STATUSES} />
          <FilterSelect name="light" placeholder="Todo semáforo" options={[["rojo", "Rojo"], ["amarillo", "Amarillo"], ["verde", "Verde"]]} />
          <FilterSelect name="responsible" placeholder="Responsable" options={opts.members} />
          <FilterDate name="from" label="Desde" /><FilterDate name="to" label="Hasta" />
        </FilterBar>
        <DeadlineTable items={filtered} settings={s} canEdit={ctx.can("proceedings.manage")} canDelete={ctx.can("records.delete")} showMatter />
      </Card>
    </>
  );
}
