"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { enumOf, optDate, optMoney, optStr, optUuid, reqStr, reqUuid } from "@/lib/validation";
import { MATTER_TYPES } from "@/lib/constants";
import { assertCase, assertMatter, softDelete } from "@/server/common";

const schema = z.object({
  case_id: reqUuid("el caso"),
  matter_type: enumOf(MATTER_TYPES, "el tipo de expediente"),
  jurisdiction: optStr(120), specialty: reqStr("La especialidad", 80), process_type: optStr(160),
  authority: optStr(250), filing_number: optStr(60), plaintiff: optStr(1000), defendant: optStr(1000), attorneys: optStr(1000),
  filed_at: optDate(), admitted_at: optDate(), amount: optMoney(), status_id: reqUuid("el estado procesal"),
  responsible_id: optUuid(), notes: optStr(),
}).superRefine((d, c) => {
  if (d.filed_at && d.admitted_at && d.admitted_at < d.filed_at) c.addIssue({ code: "custom", path: ["admitted_at"], message: "La admisión no puede ser anterior a la presentación." });
  if (d.filing_number && !/^[0-9A-Za-z\-\s.]+$/.test(d.filing_number)) c.addIssue({ code: "custom", path: ["filing_number"], message: "Use solo números, letras y guiones." });
});
const cols = ["case_id", "matter_type", "jurisdiction", "specialty", "process_type", "authority", "filing_number", "plaintiff", "defendant", "attorneys", "filed_at", "admitted_at", "amount", "status_id", "responsible_id", "notes"] as const;

export async function createMatterAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(schema, fd);
    if (!ctx.tenant.scopeAll && !d.responsible_id) d.responsible_id = ctx.user.id;
    const id = await ctx.db(async (tx) => {
      await assertCase(tx, d.case_id);
      // El código EXP-AAAA-NNN lo asigna la base de datos de forma transaccional.
      return (await tx.query(`INSERT INTO matters(organization_id, ${cols.join(",")}, created_by) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(",")}, $${cols.length + 2}) RETURNING id`,
        [ctx.org.id, ...cols.map((c) => d[c]), ctx.user.id])).rows[0].id;
    });
    redirect(`/expedientes/${id}`);
  });
}

export async function updateMatterAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(schema, fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, id);
      await assertCase(tx, d.case_id);
      const term = await tx.query("SELECT is_terminal FROM matter_statuses WHERE id=$1", [d.status_id]);
      await tx.query(`UPDATE matters SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")},
        closed_at = CASE WHEN $${cols.length + 2} THEN coalesce(closed_at, (now() AT TIME ZONE 'America/Bogota')::date) ELSE NULL END WHERE id = $1`,
        [id, ...cols.map((c) => d[c]), !!term.rows[0]?.is_terminal]);
    });
  });
}

export async function changeMatterStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(z.object({ id: reqUuid("el expediente"), status_id: reqUuid("el nuevo estado"), note: optStr(1000) }), fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.id);
      const st = await tx.query("SELECT is_terminal FROM matter_statuses WHERE id=$1 AND is_active", [d.status_id]);
      if (!st.rowCount) throw new UserError("Estado no válido.");
      await tx.query("SELECT set_config('app.status_note', $1, true)", [d.note ?? ""]);
      await tx.query(`UPDATE matters SET status_id = $2,
        closed_at = CASE WHEN $3 THEN coalesce(closed_at, (now() AT TIME ZONE 'America/Bogota')::date) ELSE NULL END WHERE id = $1`, [d.id, d.status_id, st.rows[0].is_terminal]);
    });
  });
}

export async function addAssigneeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(z.object({ matter_id: reqUuid("el expediente"), user_id: reqUuid("el usuario") }), fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.matter_id);
      await tx.query("INSERT INTO matter_assignees(organization_id, matter_id, user_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [ctx.org.id, d.matter_id, d.user_id]);
    });
  });
}
export async function removeAssigneeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(z.object({ matter_id: reqUuid("el expediente"), user_id: reqUuid("el usuario") }), fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.matter_id);
      await tx.query("DELETE FROM matter_assignees WHERE matter_id=$1 AND user_id=$2", [d.matter_id, d.user_id]);
    });
  });
}

export async function deleteMatterAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const id = String(fd.get("id"));
    let caseId = "";
    await softDelete(ctx, "matters", id, async (tx) => { caseId = (await assertMatter(tx, id))!.case_id; });
    redirect(`/casos/${caseId}`);
  });
}
