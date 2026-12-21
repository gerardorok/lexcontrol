"use server";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { optDate, optStr, reqDate, reqStr, reqUuid } from "@/lib/validation";
import { assertMatter, softDelete } from "@/server/common";
import { todayBogota } from "@/lib/terms/dates";

const schema = z.object({
  matter_id: reqUuid("el expediente"), occurred_on: reqDate("La fecha"), action_type: reqStr("El tipo de actuación", 120),
  description: reqStr("La descripción", 5000), authority: optStr(250), notified_on: optDate(), notes: optStr(),
}).superRefine((d, c) => {
  if (d.notified_on && d.notified_on < d.occurred_on) c.addIssue({ code: "custom", path: ["notified_on"], message: "La notificación no puede ser anterior a la actuación." });
  if (d.occurred_on > todayBogota()) c.addIssue({ code: "custom", path: ["occurred_on"], message: "La actuación no puede tener fecha futura." });
});
const cols = ["occurred_on", "action_type", "description", "authority", "notified_on", "notes"] as const;

export async function createProceedingAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const d = parseForm(schema, fd);
    // Registrar una actuación NO genera términos automáticamente: el usuario decide.
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.matter_id);
      await tx.query(`INSERT INTO proceedings(organization_id, matter_id, ${cols.join(",")}, created_by) VALUES ($1,$2,${cols.map((_, i) => `$${i + 3}`).join(",")},$${cols.length + 3})`,
        [ctx.org.id, d.matter_id, ...cols.map((c) => d[c]), ctx.user.id]);
    });
  });
}

export async function updateProceedingAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const d = parseForm(schema, fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.matter_id);
      const r = await tx.query(`UPDATE proceedings SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(", ")} WHERE id = $1 AND matter_id = $2 AND deleted_at IS NULL`, [id, d.matter_id, ...cols.map((c) => d[c])]);
      if (!r.rowCount) throw new UserError("La actuación no existe.");
    });
  });
}

export async function deleteProceedingAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const id = String(fd.get("id"));
    await softDelete(ctx, "proceedings", id, async (tx) => {
      const r = await tx.query("SELECT matter_id FROM proceedings WHERE id=$1", [id]);
      await assertMatter(tx, r.rows[0]?.matter_id);
    });
  });
}
