"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { enumOf, optDate, optStr, optUuid, reqStr, reqUuid } from "@/lib/validation";
import { PRIORITIES, TASK_STATUSES } from "@/lib/constants";
import { assertCase, assertMatter, softDelete } from "@/server/common";
import { bogotaToUTC } from "@/lib/format";
import type { Tx } from "@/lib/db";

const schema = z.object({
  title: reqStr("El nombre", 250), description: optStr(), responsible_id: optUuid(), due_date: optDate(),
  priority: enumOf(PRIORITIES, "la prioridad"), status: enumOf(TASK_STATUSES, "el estado"),
  case_id: optUuid(), matter_id: optUuid(), proceeding_id: optUuid(), notes: optStr(),
});
const cols = ["title", "description", "responsible_id", "due_date", "priority", "status", "case_id", "matter_id", "proceeding_id", "notes"] as const;

async function normalize(tx: Tx, d: z.infer<typeof schema>) {
  const m = await assertMatter(tx, d.matter_id);
  if (m) d.case_id = m.case_id; // la tarea del expediente pertenece a su caso
  await assertCase(tx, d.case_id);
}

export async function createTaskAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("tasks.manage");
    const d = parseForm(schema, fd);
    if (!d.responsible_id) d.responsible_id = ctx.user.id;
    await ctx.db(async (tx) => {
      await normalize(tx, d);
      const { rows: [t] } = await tx.query(`INSERT INTO tasks(organization_id, ${cols.join(",")}, completed_at, created_by) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(",")}, $${cols.length + 2}, $${cols.length + 3}) RETURNING id, code`,
        [ctx.org.id, ...cols.map((c) => d[c]), d.status === "completada" ? new Date() : null, ctx.user.id]);
      if (d.responsible_id !== ctx.user.id) {
        await tx.query("INSERT INTO notifications(organization_id, user_id, title, body, link) VALUES ($1,$2,$3,$4,$5)",
          [ctx.org.id, d.responsible_id, `Nueva tarea asignada: ${d.title}`, `${ctx.user.fullName} le asignó la tarea ${t.code}.`, `/tareas/${t.id}`]).catch(() => {});
      }
    });
  });
}

export async function updateTaskAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("tasks.manage");
    const d = parseForm(schema, fd);
    await ctx.db(async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM tasks WHERE id=$1 AND deleted_at IS NULL", [id]);
      if (!cur.rowCount) throw new UserError("La tarea no existe.");
      await assertMatter(tx, cur.rows[0].matter_id);
      await normalize(tx, d);
      await tx.query(`UPDATE tasks SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")},
        completed_at = CASE WHEN $7 = 'completada' THEN coalesce(completed_at, now()) ELSE NULL END WHERE id = $1`, [id, ...cols.map((c) => d[c])]);
    });
  });
}

/** Cambio rápido de estado (Kanban y listas). */
export async function setTaskStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("tasks.manage");
    const d = parseForm(z.object({ id: reqUuid("la tarea"), status: enumOf(TASK_STATUSES, "el estado") }), fd);
    await ctx.db(async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM tasks WHERE id=$1 AND deleted_at IS NULL", [d.id]);
      if (!cur.rowCount) throw new UserError("La tarea no existe.");
      await assertMatter(tx, cur.rows[0].matter_id);
      await tx.query(`UPDATE tasks SET status=$2, completed_at = CASE WHEN $2='completada' THEN coalesce(completed_at, now()) ELSE NULL END WHERE id=$1`, [d.id, d.status]);
    });
  });
}

/** Genera un evento de agenda a partir de la tarea. */
export async function taskToEventAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("tasks.manage", "agenda.manage");
    const id = String(fd.get("id"));
    await ctx.db(async (tx) => {
      const { rows: [t] } = await tx.query("SELECT * FROM tasks WHERE id=$1 AND deleted_at IS NULL", [id]);
      if (!t) throw new UserError("La tarea no existe.");
      await assertMatter(tx, t.matter_id);
      if (!t.due_date) throw new UserError("La tarea no tiene fecha límite.");
      const dup = await tx.query("SELECT 1 FROM events WHERE task_id=$1 AND deleted_at IS NULL", [id]);
      if (dup.rowCount) throw new UserError("La tarea ya tiene un evento en la agenda.");
      await tx.query(`INSERT INTO events(organization_id, title, description, category, starts_at, ends_at, all_day, matter_id, task_id, responsible_id, priority, created_by)
        VALUES ($1,$2,$3,'compromiso',$4,$5,true,$6,$7,$8,$9,$10)`,
        [ctx.org.id, `Tarea: ${t.title}`, t.description, bogotaToUTC(t.due_date, "00:00"), bogotaToUTC(t.due_date, "23:59"), t.matter_id, id, t.responsible_id, t.priority, ctx.user.id]);
    });
  });
}

export async function deleteTaskAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("tasks.manage");
    const id = String(fd.get("id"));
    await softDelete(ctx, "tasks", id, async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM tasks WHERE id=$1", [id]);
      await assertMatter(tx, cur.rows[0]?.matter_id);
    });
    if (fd.get("_back")) redirect(String(fd.get("_back")));
  });
}
