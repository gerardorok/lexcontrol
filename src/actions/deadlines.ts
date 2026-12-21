"use server";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { bool, enumOf, optDate, optStr, optUuid, reqDate, reqInt, reqStr, reqUuid } from "@/lib/validation";
import { COUNT_TYPES, START_RULES, UNITS } from "@/lib/constants";
import { assertMatter, softDelete } from "@/server/common";
import { computeTerm } from "@/server/terms";
import type { CountType, StartRule, Unit } from "@/lib/terms/engine";

const calcSchema = z.object({
  base_date: reqDate("La fecha inicial"), duration: reqInt("La duración"), unit: enumOf(UNITS, "la unidad"),
  count_type: enumOf(COUNT_TYPES, "el tipo de conteo"), start_rule: enumOf(START_RULES, "la regla de inicio"),
  extend: bool(), jurisdiction: optStr(120),
});

/** Calcula una fecha SUGERIDA sin guardar nada. */
export async function previewTermAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const d = parseForm(calcSchema, fd);
    const r = await ctx.db((tx) => computeTerm(tx, {
      baseDate: d.base_date, duration: d.duration, unit: d.unit as Unit, countType: d.count_type as CountType,
      startRule: d.start_rule as StartRule, extendIfNonWorking: d.extend, jurisdiction: d.jurisdiction,
    }));
    return { ok: true, data: r as any };
  });
}

const saveSchema = calcSchema.extend({
  matter_id: reqUuid("el expediente"), proceeding_id: optUuid(), rule_id: optUuid(),
  title: reqStr("El título", 250), action_type: optStr(120), notified_on: optDate(),
  due_date: optDate(), legal_basis: optStr(500), notes: optStr(), responsible_id: optUuid(),
  confirm: bool(), verified: bool(),
}).superRefine((d, c) => {
  if (d.confirm && !d.verified) c.addIssue({ code: "custom", path: ["verified"], message: "Debe declarar que verificó la regla aplicable para confirmar." });
  if (d.confirm && !d.due_date) c.addIssue({ code: "custom", path: ["due_date"], message: "Indique la fecha de vencimiento confirmada." });
});

export async function saveDeadlineAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const d = parseForm(saveSchema, fd);
    await ctx.db(async (tx) => {
      await assertMatter(tx, d.matter_id);
      const calc = await computeTerm(tx, {
        baseDate: d.base_date, duration: d.duration, unit: d.unit as Unit, countType: d.count_type as CountType,
        startRule: d.start_rule as StartRule, extendIfNonWorking: d.extend, jurisdiction: d.jurisdiction,
      });
      const trace = { input: { ...d, confirm: undefined, verified: undefined }, ...calc, calculated_at: new Date().toISOString() };
      await tx.query(`INSERT INTO deadlines(organization_id, matter_id, proceeding_id, rule_id, title, action_type, notified_on, start_date, duration, unit, count_type,
          computed_due_date, calc_trace, due_date, legal_basis, notes, responsible_id, status, confirmed_by, confirmed_at, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [ctx.org.id, d.matter_id, d.proceeding_id, d.rule_id, d.title, d.action_type, d.notified_on, d.base_date, d.duration, d.unit, d.count_type,
         calc.dueDate, trace, d.confirm ? d.due_date : null, d.legal_basis, d.notes, d.responsible_id ?? ctx.user.id,
         d.confirm ? "confirmado" : "por_confirmar", d.confirm ? ctx.user.id : null, d.confirm ? new Date() : null, ctx.user.id]);
    });
  });
}

export async function confirmDeadlineAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const d = parseForm(z.object({ id: reqUuid("el término"), due_date: reqDate("La fecha de vencimiento"), verified: bool(), notes: optStr() }).refine((x) => x.verified, { path: ["verified"], message: "Debe declarar que verificó la regla aplicable." }), fd);
    await ctx.db(async (tx) => {
      const r = await tx.query("SELECT matter_id FROM deadlines WHERE id=$1 AND deleted_at IS NULL", [d.id]);
      if (!r.rowCount) throw new UserError("El término no existe.");
      await assertMatter(tx, r.rows[0].matter_id);
      await tx.query(`UPDATE deadlines SET due_date=$2, status='confirmado', confirmed_by=$3, confirmed_at=now(), notes=coalesce($4, notes) WHERE id=$1`, [d.id, d.due_date, ctx.user.id, d.notes]);
    });
  });
}

export async function setDeadlineStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const d = parseForm(z.object({ id: reqUuid("el término"), status: enumOf([["cumplido", ""], ["cancelado", ""], ["confirmado", ""]] as const, "el estado") }), fd);
    await ctx.db(async (tx) => {
      const r = await tx.query("SELECT matter_id, due_date FROM deadlines WHERE id=$1 AND deleted_at IS NULL", [d.id]);
      if (!r.rowCount) throw new UserError("El término no existe.");
      await assertMatter(tx, r.rows[0].matter_id);
      if (d.status === "confirmado" && !r.rows[0].due_date) throw new UserError("Confirme primero la fecha de vencimiento.");
      await tx.query(`UPDATE deadlines SET status=$2, completed_at = CASE WHEN $2='cumplido' THEN now() ELSE NULL END WHERE id=$1`, [d.id, d.status]);
    });
  });
}

export async function deleteDeadlineAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("proceedings.manage");
    const id = String(fd.get("id"));
    await softDelete(ctx, "deadlines", id, async (tx) => {
      const r = await tx.query("SELECT matter_id FROM deadlines WHERE id=$1", [id]);
      await assertMatter(tx, r.rows[0]?.matter_id);
    });
  });
}
