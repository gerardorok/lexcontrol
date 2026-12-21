import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus, Trash2, Download } from "lucide-react";
import { requireContext } from "@/lib/context";
import { getClient } from "@/server/clients";
import { members, memberOptions, pickers } from "@/server/common";
import { Badge, Card, CardHeader, DL, DemoBadge, EmptyState, PageHeader, Table, TBody, THead, Tabs } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { ClientForm } from "@/components/forms/client-form";
import { CaseForm } from "@/components/forms/case-form";
import { ActivityList } from "@/components/activity";
import { FinanceCards } from "@/components/finance-cards";
import { deleteClientAction, updateClientAction } from "@/actions/clients";
import { createCaseAction } from "@/actions/cases";
import { CASE_STATUSES, CLIENT_STATUSES, DOC_CATEGORIES, ID_TYPES, label } from "@/lib/constants";
import { date } from "@/lib/format";

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireContext("clients.view");
  const { id } = await params;
  const { tab = "general" } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getClient(ctx, id);
  if (!data) notFound();
  const { client: c, cases, matters, documents, finance, activity } = data;
  const opts = ctx.can("matters.manage") ? await ctx.db(async (tx) => ({ ...(await pickers(tx, ["clients"])), members: memberOptions(await members(tx)) })) : null;
  const base = `/clientes/${id}`;
  const tabs = [
    { key: "general", label: "Datos generales", href: base },
    { key: "casos", label: "Casos", href: `${base}?tab=casos`, count: cases.length },
    { key: "expedientes", label: "Expedientes", href: `${base}?tab=expedientes`, count: matters.length },
    ...(ctx.can("documents.view") ? [{ key: "documentos", label: "Documentos", href: `${base}?tab=documentos`, count: documents.length }] : []),
    ...(finance ? [{ key: "finanzas", label: "Información financiera", href: `${base}?tab=finanzas` }] : []),
    { key: "historial", label: "Historial", href: `${base}?tab=historial` },
  ];
  return (
    <>
      <PageHeader crumbs={[{ href: "/clientes", label: "Clientes" }, { label: c.code }]}
        title={<>{c.full_name}<DemoBadge show={c.is_demo} /></>}
        subtitle={<>{c.code} · {label(ID_TYPES, c.id_type)} {c.id_number} · <Badge tone={c.status === "activo" ? "green" : "zinc"}>{label(CLIENT_STATUSES, c.status)}</Badge></>}
        actions={<>
          {opts && <Modal title="Nuevo caso" trigger={<><Plus className="size-4" />Nuevo caso</>} size="lg"><CaseForm action={createCaseAction} clients={opts.clients!} members={opts.members} defaults={{ client_id: c.id }} /></Modal>}
          {ctx.can("clients.manage") && <Modal title="Editar cliente" triggerVariant="secondary" trigger={<><Pencil className="size-4" />Editar</>}><ClientForm action={updateClientAction.bind(null, c.id)} defaults={c} /></Modal>}
          {ctx.can("clients.manage") && ctx.can("records.delete") && <ActionButton action={deleteClientAction} fields={{ id: c.id }} variant="ghost" size="md" confirm="¿Eliminar este cliente? Quedará registrado en la auditoría."><Trash2 className="size-4" /></ActionButton>}
        </>} />
      <Tabs tabs={tabs} active={tab} />
      {tab === "general" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <DL items={[
              ["Tipo de persona", c.person_type === "juridica" ? "Persona jurídica" : "Persona natural"],
              ["Identificación", `${label(ID_TYPES, c.id_type)} ${c.id_number}`],
              ...(c.person_type === "juridica" ? [["Representante legal", `${c.legal_rep_name ?? "—"}${c.legal_rep_id ? ` (${c.legal_rep_id})` : ""}`] as [string, string]] : []),
              ["Teléfono", c.phone], ["Correo electrónico", c.email], ["Dirección", c.address],
              ["Ciudad", c.city], ["Departamento", c.department], ["Fecha de registro", date(c.created_at)], ["Registrado por", c.created_by_name],
            ]} />
            {c.notes && <div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-medium text-slate-500">Información adicional</p><p className="mt-1 whitespace-pre-wrap text-sm">{c.notes}</p></div>}
          </Card>
          <Card className="p-5">
            <p className="text-sm font-semibold">Resumen</p>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Casos</dt><dd className="font-medium">{cases.length}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Expedientes</dt><dd className="font-medium">{matters.length}</dd></div>
              {ctx.can("documents.view") && <div className="flex justify-between"><dt className="text-slate-500">Documentos</dt><dd className="font-medium">{documents.length}</dd></div>}
            </dl>
          </Card>
        </div>
      )}
      {tab === "casos" && (
        <Card>{cases.length === 0 ? <EmptyState title="Sin casos" description="Este cliente aún no tiene casos registrados." /> : (
          <Table><THead><th className="th">Código</th><th className="th">Asunto</th><th className="th">Especialidad</th><th className="th">Responsable</th><th className="th">Expedientes</th><th className="th">Estado</th><th className="th">Apertura</th></THead>
            <TBody>{cases.map((k) => (
              <tr key={k.id}><td className="td font-mono text-xs">{k.code}</td><td className="td"><Link className="link" href={`/casos/${k.id}`}>{k.title}</Link></td>
                <td className="td">{k.specialty}</td><td className="td">{k.responsible_name ?? "—"}</td><td className="td">{k.n_matters}</td>
                <td className="td"><Badge>{label(CASE_STATUSES, k.status)}</Badge></td><td className="td">{date(k.opened_at)}</td></tr>))}
            </TBody></Table>)}
        </Card>
      )}
      {tab === "expedientes" && (
        <Card>{matters.length === 0 ? <EmptyState title="Sin expedientes" /> : (
          <Table><THead><th className="th">Código</th><th className="th">Caso</th><th className="th">Radicado</th><th className="th">Despacho</th><th className="th">Estado</th></THead>
            <TBody>{matters.map((m) => (
              <tr key={m.id}><td className="td"><Link className="link font-mono text-xs" href={`/expedientes/${m.id}`}>{m.code}</Link></td><td className="td">{m.case_title}</td>
                <td className="td font-mono text-xs">{m.filing_number ?? "—"}</td><td className="td">{m.authority ?? "—"}</td><td className="td"><Badge tone={m.color}>{m.status_name}</Badge></td></tr>))}
            </TBody></Table>)}
        </Card>
      )}
      {tab === "documentos" && (
        <Card>{documents.length === 0 ? <EmptyState title="Sin documentos" /> : (
          <Table><THead><th className="th">Documento</th><th className="th">Clasificación</th><th className="th">Archivo</th><th className="th">Fecha</th><th className="th"></th></THead>
            <TBody>{documents.map((d) => (
              <tr key={d.id}><td className="td"><Link className="link" href={`/documentos/${d.id}`}>{d.title}</Link></td><td className="td">{label(DOC_CATEGORIES, d.category)}</td>
                <td className="td text-xs text-slate-500">{d.original_name}</td><td className="td">{date(d.created_at)}</td>
                <td className="td"><a className="link inline-flex items-center gap-1 text-xs" href={`/api/documentos/${d.id}`}><Download className="size-3.5" />Descargar</a></td></tr>))}
            </TBody></Table>)}
        </Card>
      )}
      {tab === "finanzas" && finance && (
        <div className="space-y-4"><FinanceCards f={finance} />
          <p className="text-sm"><Link className="link" href={`/finanzas?client=${c.id}`}>Ver movimientos detallados en Finanzas →</Link></p></div>
      )}
      {tab === "historial" && <Card><CardHeader title="Historial de actividad" subtitle="Cambios registrados sobre el cliente y sus casos/expedientes" /><ActivityList items={activity} /></Card>}
    </>
  );
}
