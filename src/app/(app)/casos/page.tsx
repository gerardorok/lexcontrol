import Link from "next/link";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listCases } from "@/server/cases";
import { members, memberOptions, pickers, type SP } from "@/server/common";
import { Badge, Card, DemoBadge, EmptyState, PageHeader, Pagination, SortTh, Table, TBody, THead } from "@/components/ui";
import { FilterBar, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { CaseForm } from "@/components/forms/case-form";
import { createCaseAction } from "@/actions/cases";
import { CASE_STATUSES, SPECIALTIES, label } from "@/lib/constants";
import { date } from "@/lib/format";
export const metadata = { title: "Casos" };

export default async function CasesPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const [r, opts] = await Promise.all([listCases(ctx, sp), ctx.db(async (tx) => ({ ...(await pickers(tx, ["clients"])), members: memberOptions(await members(tx)) }))]);
  return (
    <>
      <PageHeader title="Casos jurídicos" subtitle={ctx.tenant.scopeAll ? "Todos los casos de la organización" : "Casos en los que usted participa"}
        actions={ctx.can("matters.manage") && <Modal title="Nuevo caso" size="lg" trigger={<><Plus className="size-4" />Nuevo caso</>}><CaseForm action={createCaseAction} clients={opts.clients!} members={opts.members} /></Modal>} />
      <Card>
        <FilterBar placeholder="Código, asunto o cliente…">
          <FilterSelect name="status" placeholder="Todos los estados" options={CASE_STATUSES} />
          <FilterSelect name="specialty" placeholder="Todas las especialidades" options={SPECIALTIES.map((s) => [s, s] as const)} />
          <FilterSelect name="responsible" placeholder="Todos los abogados" options={opts.members} />
        </FilterBar>
        {r.data.length === 0 ? <EmptyState title="No hay casos" description="Cree un caso para un cliente y luego agregue sus expedientes." /> : (
          <Table>
            <THead>
              <SortTh label="Código" col="code" params={sp} /><SortTh label="Asunto" col="title" params={sp} /><SortTh label="Cliente" col="client" params={sp} />
              <th className="th hidden md:table-cell">Especialidad</th><th className="th hidden lg:table-cell">Responsable</th><th className="th">Exp.</th><th className="th">Estado</th>
              <SortTh label="Apertura" col="opened" params={sp} className="hidden md:table-cell" />
            </THead>
            <TBody>{r.data.map((k) => (
              <tr key={k.id} className="hover:bg-slate-50/60">
                <td className="td font-mono text-xs">{k.code}</td>
                <td className="td"><Link className="link" href={`/casos/${k.id}`}>{k.title}</Link><DemoBadge show={k.is_demo} /></td>
                <td className="td">{k.client_name}</td><td className="td hidden md:table-cell">{k.specialty}</td>
                <td className="td hidden lg:table-cell">{k.responsible_name ?? "—"}</td><td className="td tabular-nums">{k.n_matters}</td>
                <td className="td"><Badge tone={k.status === "cerrado" ? "zinc" : k.status === "suspendido" ? "rose" : "blue"}>{label(CASE_STATUSES, k.status)}</Badge></td>
                <td className="td hidden whitespace-nowrap md:table-cell">{date(k.opened_at)}</td>
              </tr>))}
            </TBody>
          </Table>
        )}
        <Pagination page={r.page} pageSize={r.pageSize} total={r.total} params={sp} />
      </Card>
    </>
  );
}
