import { Upload } from "lucide-react";
import { requireContext } from "@/lib/context";
import { listDocuments } from "@/server/legal";
import { pickers, type SP } from "@/server/common";
import { Card, PageHeader } from "@/components/ui";
import { FilterBar, FilterSelect } from "@/components/ui/filters";
import { Modal } from "@/components/ui/modal";
import { DocumentForm } from "@/components/forms/legal-forms";
import { DocumentTable } from "@/components/legal";
import { uploadDocumentAction } from "@/actions/documents";
import { DOC_CATEGORIES } from "@/lib/constants";
export const metadata = { title: "Documentos" };

export default async function DocumentsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext("documents.view");
  const sp = await searchParams;
  const { docs, opts } = await ctx.db(async (tx) => ({
    docs: await listDocuments(tx, { q: sp.q, category: sp.category, client: sp.client, matter: sp.matter, tag: sp.tag }),
    opts: await pickers(tx, ["clients", "matters"]),
  }));
  return (
    <>
      <PageHeader title="Documentos" subtitle="Repositorio privado. Los archivos solo se descargan con sesión y permiso; no existen enlaces públicos."
        actions={ctx.can("documents.manage") && <Modal title="Cargar documento" trigger={<><Upload className="size-4" />Cargar documento</>}><DocumentForm action={uploadDocumentAction} links={{ clients: opts.clients, matters: opts.matters }} /></Modal>} />
      <Card>
        <FilterBar placeholder="Título, descripción, nombre de archivo o etiqueta…">
          <FilterSelect name="category" placeholder="Toda clasificación" options={DOC_CATEGORIES} />
          <FilterSelect name="client" placeholder="Todos los clientes" options={opts.clients!} />
          <FilterSelect name="matter" placeholder="Todos los expedientes" options={opts.matters!} />
        </FilterBar>
        <DocumentTable items={docs} showLinks />
      </Card>
    </>
  );
}
