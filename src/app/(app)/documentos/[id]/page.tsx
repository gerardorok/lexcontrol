import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Pencil, Trash2, Upload, Sparkles } from "lucide-react";
import { requireContext } from "@/lib/context";
import { one, rows } from "@/lib/db";
import { pickers } from "@/server/common";
import { Badge, Card, CardHeader, DL, PageHeader, Table, TBody, THead, btn } from "@/components/ui";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { DocumentForm, VersionForm } from "@/components/forms/legal-forms";
import { fmtSize } from "@/components/legal";
import { deleteDocumentAction, newVersionAction, updateDocumentAction } from "@/actions/documents";
import { DOC_CATEGORIES, label } from "@/lib/constants";
import { dateTime } from "@/lib/format";

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext("documents.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { d, versions, opts } = await ctx.db(async (tx) => ({
    d: await one<any>(tx, `SELECT d.*, c.full_name AS client_name, k.code AS case_code, m.code AS matter_code, p.action_type AS proceeding_type, t.code AS task_code, u.full_name AS created_by_name
      FROM documents d LEFT JOIN clients c ON c.id = d.client_id LEFT JOIN cases k ON k.id = d.case_id LEFT JOIN matters m ON m.id = d.matter_id
      LEFT JOIN proceedings p ON p.id = d.proceeding_id LEFT JOIN tasks t ON t.id = d.task_id LEFT JOIN users u ON u.id = d.created_by
      WHERE d.id = $1 AND d.deleted_at IS NULL AND app_can_see_matter(d.matter_id)`, [id]),
    versions: await rows<any>(tx, `SELECT v.*, u.full_name FROM document_versions v LEFT JOIN users u ON u.id = v.uploaded_by WHERE v.document_id = $1 ORDER BY v.version DESC`, [id]),
    opts: await pickers(tx, ["clients", "matters"]),
  }));
  if (!d) notFound();
  const cur = versions[0];
  const previewable = /^(application\/pdf|image\/)/.test(cur?.mime_type ?? "");
  return (
    <>
      <PageHeader crumbs={[{ href: "/documentos", label: "Documentos" }, { label: d.title }]} title={d.title}
        subtitle={<><Badge>{label(DOC_CATEGORIES, d.category)}</Badge> · versión {d.current_version} · {cur?.original_name}</>}
        actions={<>
          <a href={`/api/documentos/${id}`} className={btn("primary")}><Download className="size-4" />Descargar</a>
          {ctx.can("documents.manage") && <>
            <Modal title="Nueva versión" triggerVariant="secondary" trigger={<><Upload className="size-4" />Nueva versión</>}><VersionForm action={newVersionAction} id={id} /></Modal>
            <Modal title="Editar información" triggerVariant="ghost" trigger={<Pencil className="size-4" />}><DocumentForm edit action={updateDocumentAction.bind(null, id)} defaults={d} links={{ clients: opts.clients, matters: opts.matters }} /></Modal>
            {ctx.can("records.delete") && <ActionButton action={deleteDocumentAction} fields={{ id }} variant="ghost" size="md" confirm="¿Eliminar este documento? El archivo se conserva para trazabilidad."><Trash2 className="size-4" /></ActionButton>}
          </>}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          {previewable ? (
            cur.mime_type === "application/pdf"
              ? <iframe src={`/api/documentos/${id}?inline=1`} className="h-[75vh] w-full" title="Vista previa" />
              : <img src={`/api/documentos/${id}?inline=1`} alt={d.title} className="mx-auto max-h-[75vh] object-contain" />
          ) : <div className="p-10 text-center text-sm text-slate-500">La vista previa no está disponible para archivos {cur?.original_name.split(".").pop()?.toUpperCase()}. Descárguelo para abrirlo.</div>}
        </Card>
        <div className="space-y-6">
          <Card className="p-5"><DL cols={1} items={[
            ["Cliente", d.client_name && <Link key="c" className="link" href={`/clientes/${d.client_id}`}>{d.client_name}</Link>],
            ["Caso", d.case_code && <Link key="k" className="link" href={`/casos/${d.case_id}`}>{d.case_code}</Link>],
            ["Expediente", d.matter_code && <Link key="m" className="link font-mono" href={`/expedientes/${d.matter_id}?tab=documentos`}>{d.matter_code}</Link>],
            ["Actuación", d.proceeding_type], ["Tarea", d.task_code && <Link key="t" className="link" href={`/tareas/${d.task_id}`}>{d.task_code}</Link>],
            ["Etiquetas", d.tags?.length ? <span key="tg" className="flex flex-wrap gap-1">{d.tags.map((t: string) => <Link key={t} href={`/documentos?tag=${encodeURIComponent(t)}`}><Badge>#{t}</Badge></Link>)}</span> : null],
            ["Descripción", d.description], ["Incorporado", `${dateTime(d.created_at)} por ${d.created_by_name ?? "—"}`],
            ["Huella SHA-256", cur && <span key="h" className="break-all font-mono text-[11px] text-slate-500">{cur.sha256}</span>],
          ]} /></Card>
          <Card>
            <CardHeader title="Historial de versiones" />
            <Table><THead><th className="th">Versión</th><th className="th">Archivo</th><th className="th"></th></THead>
              <TBody>{versions.map((v) => (
                <tr key={v.id}><td className="td">v{v.version}</td><td className="td text-xs">{v.original_name} · {fmtSize(v.size_bytes)}<div className="text-slate-500">{dateTime(v.uploaded_at)} · {v.full_name}</div>{v.note && <div className="italic text-slate-500">{v.note}</div>}</td>
                  <td className="td"><a className="link text-xs" href={`/api/documentos/${id}?v=${v.version}`}>Descargar</a></td></tr>))}
              </TBody></Table>
          </Card>
          <Card className="p-5 text-xs text-slate-500"><p className="flex items-center gap-1.5 font-medium text-slate-700"><Sparkles className="size-3.5" />Lectura automática (OCR / IA)</p>
            <p className="mt-1">Funcionalidad preparada en la arquitectura (campos de texto extraído y metadatos) pero aún no habilitada. Ningún contenido se envía a servicios externos.</p></Card>
        </div>
      </div>
    </>
  );
}
