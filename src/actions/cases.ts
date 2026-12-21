"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { enumOf, optStr, optUuid, reqDate, reqStr, reqUuid } from "@/lib/validation";
import { CASE_STATUSES } from "@/lib/constants";
import { assertCase, softDelete } from "@/server/common";

const schema = z.object({
  client_id: reqUuid("el cliente"),
  title: reqStr("El nombre del asunto", 250),
  description: optStr(), specialty: reqStr("La especialidad", 80), action_type: optStr(120),
  responsible_id: optUuid(), opened_at: reqDate("La fecha de apertura"),
  status: enumOf(CASE_STATUSES, "el estado"), notes: optStr(),
});
const cols = ["client_id", "title", "description", "specialty", "action_type", "responsible_id", "opened_at", "status", "notes"] as const;

export async function createCaseAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(schema, fd);
    // Si el usuario no ve todos los casos, queda como responsable para no perder acceso.
    if (!ctx.tenant.scopeAll && !d.responsible_id) d.responsible_id = ctx.user.id;
    const id = await ctx.db(async (tx) => {
      const c = await tx.query("SELECT 1 FROM clients WHERE id=$1 AND deleted_at IS NULL", [d.client_id]);
      if (!c.rowCount) throw new UserError("El cliente seleccionado no existe.");
      return (await tx.query(`INSERT INTO cases(organization_id, ${cols.join(",")}, created_by) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(",")}, $${cols.length + 2}) RETURNING id`,
        [ctx.org.id, ...cols.map((c) => d[c]), ctx.user.id])).rows[0].id;
    });
    redirect(`/casos/${id}`);
  });
}

export async function updateCaseAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const d = parseForm(schema, fd);
    await ctx.db(async (tx) => {
      await assertCase(tx, id);
      await tx.query(`UPDATE cases SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...cols.map((c) => d[c])]);
    });
  });
}

export async function deleteCaseAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("matters.manage");
    const id = String(fd.get("id"));
    await softDelete(ctx, "cases", id, async (tx) => {
      await assertCase(tx, id);
      const { rows } = await tx.query("SELECT count(*)::int n FROM matters WHERE case_id = $1 AND deleted_at IS NULL", [id]);
      if (rows[0].n > 0) throw new UserError("El caso tiene expedientes. Elimínelos primero o cierre el caso.");
    });
    redirect("/casos");
  });
}
