import Link from "next/link";
import { Plus } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listClients } from "@/server/clients";
import { Badge, Card, DemoBadge, EmptyState, PageHeader, Pagination, SortTh, Table, TBody, THead } from "@/components/ui";
import { FilterBar, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { ClientForm } from "@/components/forms/client-form";
import { createClientAction } from "@/actions/clients";
import { CLIENT_STATUSES, label } from "@/lib/constants";
import { date } from "@/lib/format";
import type { SP } from "@/server/common";
export const metadata = { title: "Clientes" };

export default async function ClientsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext("clients.view");
  const sp = await searchParams;
  const r = await listClients(ctx, sp);
  return (
    <>
      <PageHeader title="Clientes" subtitle="Directorio de personas naturales y jurídicas"
        actions={ctx.can("clients.manage") && <Modal title="Nuevo cliente" trigger={<><Plus className="size-4" />Nuevo cliente</>}><ClientForm action={createClientAction} redirectOnCreate /></Modal>} />
      <Card>
        <FilterBar placeholder="Nombre, identificación, código, correo…">
          <FilterSelect name="status" placeholder="Todos los estados" options={CLIENT_STATUSES} />
          <FilterSelect name="type" placeholder="Todo tipo de persona" options={[["natural", "Persona natural"], ["juridica", "Persona jurídica"]]} />
        </FilterBar>
        {r.data.length === 0 ? <EmptyState title="No hay clientes" description={sp.q ? "Ningún cliente coincide con la búsqueda." : "Registre su primer cliente para empezar."} /> : (
          <Table>
            <THead>
              <SortTh label="Código" col="code" params={sp} />
              <SortTh label="Nombre / razón social" col="name" params={sp} />
              <th className="th">Identificación</th>
              <SortTh label="Ciudad" col="city" params={sp} className="hidden md:table-cell" />
              <th className="th hidden lg:table-cell">Contacto</th>
              <SortTh label="Casos" col="cases" params={sp} />
              <th className="th">Estado</th>
              <SortTh label="Registro" col="created" params={sp} className="hidden md:table-cell" />
            </THead>
            <TBody>
              {r.data.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60">
                  <td className="td font-mono text-xs">{c.code}</td>
                  <td className="td"><Link className="link" href={`/clientes/${c.id}`}>{c.full_name}</Link><DemoBadge show={c.is_demo} />
                    <div className="text-xs text-slate-500">{c.person_type === "juridica" ? "Persona jurídica" : "Persona natural"}</div></td>
                  <td className="td whitespace-nowrap">{c.id_type} {c.id_number}</td>
                  <td className="td hidden md:table-cell">{c.city ?? "—"}</td>
                  <td className="td hidden text-xs lg:table-cell">{c.phone}<div className="text-slate-500">{c.email}</div></td>
                  <td className="td tabular-nums">{c.n_cases}</td>
                  <td className="td"><Badge tone={c.status === "activo" ? "green" : c.status === "potencial" ? "blue" : "zinc"}>{label(CLIENT_STATUSES, c.status)}</Badge></td>
                  <td className="td hidden whitespace-nowrap md:table-cell">{date(c.created_at)}</td>
                </tr>
              ))}
            </TBody>
          </Table>
        )}
        <Pagination page={r.page} pageSize={r.pageSize} total={r.total} params={sp} />
      </Card>
    </>
  );
}
