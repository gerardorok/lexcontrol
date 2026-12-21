"use server";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { enumOf, optStr, optUuid, reqStr, reqUuid } from "@/lib/validation";
import { DOC_CATEGORIES } from "@/lib/constants";
import { assertCase, assertMatter, softDelete } from "@/server/common";
import { storeUpload } from "@/server/files";
import type { Tx } from "@/lib/db";

const meta = z.object({
  title: reqStr("El título", 250), description: optStr(2000), category: enumOf(DOC_CATEGORIES, "la categoría"),
  tags: z.preprocess((v) => String(v ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 15), z.array(z.string().max(40))),
  client_id: optUuid(), case_id: optUuid(), matter_id: optUuid(), proceeding_id: optUuid(), task_id: optUuid(),
});

/** Completa la jerarquía (expediente → caso → cliente) y valida acceso. */
async function resolveLinks(tx: Tx, d: z.infer<typeof meta>) {
  if (d.proceeding_id) {
    const r = await tx.query("SELECT matter_id FROM proceedings WHERE id=$1 AND deleted_at IS NULL", [d.proceeding_id]);
    if (!r.rowCount) throw new UserError("La actuación no existe.");
    d.matter_id = r.rows[0].matter_id;
  }
  if (d.task_id) {
    const r = await tx.query("SELECT matter_id, case_id FROM tasks WHERE id=$1 AND deleted_at IS NULL", [d.task_id]);
    if (!r.rowCount) throw new UserError("La tarea no existe.");
    d.matter_id ??= r.rows[0].matter_id; d.case_id ??= r.rows[0].case_id;
  }
  const m = await assertMatter(tx, d.matter_id);
  if (m) d.case_id = m.case_id;
  const c = await assertCase(tx, d.case_id);
  if (c) d.client_id = c.client_id;
}

export async function uploadDocumentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("documents.manage");
    const d = parseForm(meta, fd);
    const file = fd.get("file") as File;
    const id = await ctx.db(async (tx) => {
      await resolveLinks(tx, d);
      const f = await storeUpload(ctx.org.id, file);
      const { rows: [doc] } = await tx.query(`INSERT INTO documents(organization_id, title, description, category, tags, client_id, case_id, matter_id, proceeding_id, task_id, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [ctx.org.id, d.title, d.description, d.category, d.tags, d.client_id, d.case_id, d.matter_id, d.proceeding_id, d.task_id, ctx.user.id]);
      await tx.query(`INSERT INTO document_versions(organization_id, document_id, version, storage_key, original_name, mime_type, size_bytes, sha256, uploaded_by)
        VALUES ($1,$2,1,$3,$4,$5,$6,$7,$8)`, [ctx.org.id, doc.id, f.storageKey, f.originalName, f.mimeType, f.size, f.sha256, ctx.user.id]);
      return doc.id as string;
    });
    return { ok: true, data: { id } };
  });
}

export async function newVersionAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("documents.manage");
    const d = parseForm(z.object({ id: reqUuid("el documento"), note: optStr(500) }), fd);
    await ctx.db(async (tx) => {
      const { rows: [doc] } = await tx.query("SELECT id, matter_id, current_version FROM documents WHERE id=$1 AND deleted_at IS NULL FOR UPDATE", [d.id]);
      if (!doc) throw new UserError("El documento no existe.");
      await assertMatter(tx, doc.matter_id);
      const f = await storeUpload(ctx.org.id, fd.get("file") as File);
      const v = doc.current_version + 1;
      await tx.query(`INSERT INTO document_versions(organization_id, document_id, version, storage_key, original_name, mime_type, size_bytes, sha256, note, uploaded_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [ctx.org.id, d.id, v, f.storageKey, f.originalName, f.mimeType, f.size, f.sha256, d.note, ctx.user.id]);
      await tx.query("UPDATE documents SET current_version=$2 WHERE id=$1", [d.id, v]);
    });
  });
}

export async function updateDocumentAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("documents.manage");
    const d = parseForm(meta, fd);
    await ctx.db(async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM documents WHERE id=$1 AND deleted_at IS NULL", [id]);
      if (!cur.rowCount) throw new UserError("El documento no existe.");
      await assertMatter(tx, cur.rows[0].matter_id);
      await resolveLinks(tx, d);
      await tx.query(`UPDATE documents SET title=$2, description=$3, category=$4, tags=$5, client_id=$6, case_id=$7, matter_id=$8, proceeding_id=$9, task_id=$10 WHERE id=$1`,
        [id, d.title, d.description, d.category, d.tags, d.client_id, d.case_id, d.matter_id, d.proceeding_id, d.task_id]);
    });
  });
}

export async function deleteDocumentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("documents.manage");
    const id = String(fd.get("id"));
    // Borrado lógico: el archivo se conserva para trazabilidad y retención.
    await softDelete(ctx, "documents", id, async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM documents WHERE id=$1", [id]);
      await assertMatter(tx, cur.rows[0]?.matter_id);
    });
  });
}
