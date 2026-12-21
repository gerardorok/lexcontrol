import Link from "next/link";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listMatters, statuses } from "@/server/matters";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Badge, Card, DemoBadge, EmptyState, PageHeader, Pagination, SortTh, Table, TBody, THead } from "@/components/ui";
import { FilterBar, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { MatterForm } from "@/components/forms/matter-form";
import { createMatterAction } from "@/actions/matters";
import { MATTER_TYPES, SPECIALTIES, label } from "@/lib/constants";
import { date } from "@/lib/format";
import { diffDays, todayBogota } from "@/lib/terms/dates";
export const metadata = { title: "Expedientes" };

export default async function MattersPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const [r, opts] = await Promise.all([
    listMatters(ctx, sp),
    ctx.db(async (tx) => ({ ...(await pickers(tx, ["cases"])), members: memberOptions(await members(tx)), statuses: (await statuses(tx)).map((s: any) => [s.id, s.name] as [string, string]) })),
  ]);
  const today = todayBogota();
  return (
    <>
      <PageHeader title="Expedientes" subtitle="Unidades de seguimiento procesal, documental y financiero"
        actions={ctx.can("matters.manage") && <Modal title="Nuevo expediente" size="lg" trigger={<><Plus className="size-4" />Nuevo expediente</>}>
          {opts.cases!.length ? <MatterForm isNew action={createMatterAction} cases={opts.cases!} statuses={opts.statuses} members={opts.members} /> : <EmptyState title="Primero cree un caso" description="Los expedientes se crean dentro de un caso jurídico." action={<Link className="link" href="/casos">Ir a casos</Link>} />}
        </Modal>} />
      <Card>
        <FilterBar placeholder="Código, radicado, partes, despacho, cliente…">
          <FilterSelect name="state" placeholder="Activos y terminados" options={[["activos", "Solo activos"], ["terminados", "Solo terminados"]]} />
          <FilterSelect name="status" placeholder="Todos los estados" options={r.statuses.map((s: any) => [s.id, s.name] as [string, string])} />
          <FilterSelect name="specialty" placeholder="Especialidad" options={SPECIALTIES.map((s) => [s, s] as const)} />
          <FilterSelect name="type" placeholder="Tipo" options={MATTER_TYPES} />
          <FilterSelect name="responsible" placeholder="Abogado" options={opts.members} />
        </FilterBar>
        {r.data.length === 0 ? <EmptyState title="No hay expedientes" description="Ajuste los filtros o cree un expediente dentro de un caso." /> : (
          <Table>
            <THead>
              <SortTh label="Código" col="code" params={sp} /><th className="th">Caso / cliente</th>
              <SortTh label="Despacho / autoridad" col="authority" params={sp} className="hidden lg:table-cell" />
              <th className="th hidden md:table-cell">Radicado</th><SortTh label="Estado" col="status" params={sp} />
              <th className="th hidden md:table-cell">Responsable</th><th className="th">Próximo término</th>
            </THead>
            <TBody>{r.data.map((m) => {
              const dl = m.next_deadline ? diffDays(today, m.next_deadline) : null;
              return (
                <tr key={m.id} className="hover:bg-slate-50/60">
                  <td className="td whitespace-nowrap"><Link className="link font-mono text-xs" href={`/expedientes/${m.id}`}>{m.code}</Link><DemoBadge show={m.is_demo} /><div className="text-xs text-slate-500">{label(MATTER_TYPES, m.matter_type)} · {m.specialty}</div></td>
                  <td className="td"><span className="line-clamp-1">{m.case_title}</span><div className="text-xs text-slate-500">{m.client_name}</div></td>
                  <td className="td hidden text-xs lg:table-cell">{m.authority ?? "—"}</td>
                  <td className="td hidden font-mono text-xs md:table-cell">{m.filing_number ?? "—"}</td>
                  <td className="td"><Badge tone={m.color}>{m.status_name}</Badge></td>
                  <td className="td hidden text-xs md:table-cell">{m.responsible_name ?? "—"}</td>
                  <td className="td whitespace-nowrap text-xs">{m.next_deadline ? <span className={dl! < 0 || dl! <= ctx.org.settings.term_critical_days ? "font-semibold text-rose-700" : dl! <= ctx.org.settings.term_warning_days ? "font-medium text-amber-700" : "text-slate-700"}>{date(m.next_deadline)}</span> : "—"}</td>
                </tr>);
            })}</TBody>
          </Table>
        )}
        <Pagination page={r.page} pageSize={r.pageSize} total={r.total} params={sp} />
      </Card>
    </>
  );
}
