"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { bool, enumOf, optStr, optUuid, reqDate, reqStr, reqUuid } from "@/lib/validation";
import { EVENT_CATEGORIES, EVENT_STATUSES, PRIORITIES } from "@/lib/constants";
import { assertMatter, softDelete } from "@/server/common";
import { bogotaToUTC } from "@/lib/format";

const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
const optTime = () => z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(timeRe, "Hora no válida.").optional());
const schema = z.object({
  title: reqStr("El título", 250), description: optStr(), category: enumOf(EVENT_CATEGORIES, "la categoría"),
  date: reqDate("La fecha"), start_time: optTime(), end_time: optTime(), all_day: bool(),
  matter_id: optUuid(), task_id: optUuid(), proceeding_id: optUuid(), deadline_id: optUuid(), responsible_id: optUuid(),
  location: optStr(250),
  virtual_link: z.preprocess((v) => (v === "" ? undefined : v), z.url({ message: "Enlace no válido (use https://…)", protocol: /^https?$/ }).max(500).optional()).transform((v) => v ?? null),
  priority: enumOf(PRIORITIES, "la prioridad"), status: enumOf(EVENT_STATUSES, "el estado"), notes: optStr(),
}).superRefine((d, c) => {
  if (!d.all_day && !d.start_time) c.addIssue({ code: "custom", path: ["start_time"], message: "Indique la hora de inicio o marque 'todo el día'." });
  if (d.start_time && d.end_time && d.end_time < d.start_time) c.addIssue({ code: "custom", path: ["end_time"], message: "La hora final debe ser posterior a la inicial." });
});

function toRow(d: z.infer<typeof schema>) {
  const starts = bogotaToUTC(d.date, d.all_day ? "00:00" : d.start_time!);
  const ends = d.all_day ? bogotaToUTC(d.date, "23:59") : d.end_time ? bogotaToUTC(d.date, d.end_time) : null;
  return [d.title, d.description, d.category, starts, ends, d.all_day, d.matter_id, d.task_id, d.proceeding_id, d.deadline_id, d.responsible_id, d.location, d.virtual_link, d.priority, d.status, d.notes];
}
const cols = ["title", "description", "category", "starts_at", "ends_at", "all_day", "matter_id", "task_id", "proceeding_id", "deadline_id", "responsible_id", "location", "virtual_link", "priority", "status", "notes"];

export async function createEventAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("agenda.manage");
    const d = parseForm(schema, fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.matter_id);
      await tx.query(`INSERT INTO events(organization_id, ${cols.join(",")}, created_by) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(",")}, $${cols.length + 2})`,
        [ctx.org.id, ...toRow(d), ctx.user.id]);
    });
  });
}

export async function updateEventAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("agenda.manage");
    const d = parseForm(schema, fd);
    await ctx.db(async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM events WHERE id=$1 AND deleted_at IS NULL", [id]);
      if (!cur.rowCount) throw new UserError("El evento no existe.");
      await assertMatter(tx, cur.rows[0].matter_id);
      await assertMatter(tx, d.matter_id);
      await tx.query(`UPDATE events SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...toRow(d)]);
    });
  });
}

export async function setEventStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("agenda.manage");
    const d = parseForm(z.object({ id: reqUuid("el evento"), status: enumOf(EVENT_STATUSES, "el estado") }), fd);
    await ctx.db(async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM events WHERE id=$1 AND deleted_at IS NULL", [d.id]);
      if (!cur.rowCount) throw new UserError("El evento no existe.");
      await assertMatter(tx, cur.rows[0].matter_id);
      await tx.query("UPDATE events SET status=$2 WHERE id=$1", [d.id, d.status]);
    });
  });
}

export async function deleteEventAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("agenda.manage");
    const id = String(fd.get("id"));
    await softDelete(ctx, "events", id, async (tx) => {
      const cur = await tx.query("SELECT matter_id FROM events WHERE id=$1", [id]);
      await assertMatter(tx, cur.rows[0]?.matter_id);
    });
    if (fd.get("_back")) redirect(String(fd.get("_back")));
  });
}
