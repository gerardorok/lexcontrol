"use server";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { bool, enumOf, optDate, optMoney, optStr, optUuid, reqDate, reqInt, reqMoney, reqStr, reqUuid } from "@/lib/validation";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, FEE_TYPES, INCOME_KINDS, PAYMENT_METHODS } from "@/lib/constants";
import { assertCase, assertMatter, softDelete } from "@/server/common";
import { storeUpload } from "@/server/files";
import type { Tx } from "@/lib/db";
import type { AppContext } from "@/lib/context";
import { addMonths } from "@/lib/terms/dates";

/** Completa cliente/caso a partir del expediente y valida acceso. */
async function links(tx: Tx, d: { client_id?: string | null; case_id?: string | null; matter_id?: string | null }, requireClient = true) {
  const m = await assertMatter(tx, d.matter_id);
  if (m) d.case_id = m.case_id;
  const c = await assertCase(tx, d.case_id);
  if (c) {
    if (d.client_id && d.client_id !== c.client_id) throw new UserError("El cliente no corresponde al caso/expediente seleccionado.");
    d.client_id = c.client_id;
  }
  if (requireClient && !d.client_id) throw new UserError("Seleccione el cliente, el caso o el expediente.");
  if (d.client_id) {
    const r = await tx.query("SELECT 1 FROM clients WHERE id=$1 AND deleted_at IS NULL", [d.client_id]);
    if (!r.rowCount) throw new UserError("El cliente no existe.");
  }
}

/** Comprobante opcional adjunto como documento. */
async function receipt(ctx: AppContext, tx: Tx, fd: FormData, title: string, l: { client_id?: string | null; case_id?: string | null; matter_id?: string | null }) {
  const f = fd.get("receipt");
  if (!f || typeof f === "string" || (f as File).size === 0) return null;
  const s = await storeUpload(ctx.org.id, f as File);
  const { rows: [doc] } = await tx.query(`INSERT INTO documents(organization_id, title, category, tags, client_id, case_id, matter_id, created_by)
    VALUES ($1,$2,'comprobante','{comprobante}',$3,$4,$5,$6) RETURNING id`, [ctx.org.id, title, l.client_id, l.case_id, l.matter_id, ctx.user.id]);
  await tx.query(`INSERT INTO document_versions(organization_id, document_id, version, storage_key, original_name, mime_type, size_bytes, sha256, uploaded_by)
    VALUES ($1,$2,1,$3,$4,$5,$6,$7,$8)`, [ctx.org.id, doc.id, s.storageKey, s.originalName, s.mimeType, s.size, s.sha256, ctx.user.id]);
  return doc.id as string;
}

// ---------- Honorarios pactados ----------
const feeSchema = z.object({
  client_id: optUuid(), case_id: optUuid(), matter_id: optUuid(), description: reqStr("La descripción", 500),
  fee_type: enumOf(FEE_TYPES, "el tipo de honorario"), agreed_amount: reqMoney("El valor pactado"),
  success_percent: z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().min(0).max(100).nullable()),
  agreed_on: reqDate("La fecha del acuerdo"), notes: optStr(),
  installments: z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().int().min(0).max(120)),
  first_due: optDate(),
}).superRefine((d, c) => {
  if (d.installments > 0 && !d.first_due) c.addIssue({ code: "custom", path: ["first_due"], message: "Indique la fecha de la primera cuota." });
});

export async function createFeeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(feeSchema, fd);
    await ctx.db(async (tx) => {
      await links(tx, d);
      const { rows: [f] } = await tx.query(`INSERT INTO fee_agreements(organization_id, client_id, case_id, matter_id, description, fee_type, agreed_amount, success_percent, agreed_on, notes, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [ctx.org.id, d.client_id, d.case_id, d.matter_id, d.description, d.fee_type, d.agreed_amount, d.success_percent, d.agreed_on, d.notes, ctx.user.id]);
      // Plan de pagos en cuotas mensuales iguales (la última absorbe el redondeo).
      if (d.installments > 0) {
        const base = Math.floor((d.agreed_amount / d.installments) * 100) / 100;
        for (let i = 1; i <= d.installments; i++) {
          const amount = i === d.installments ? Math.round((d.agreed_amount - base * (d.installments - 1)) * 100) / 100 : base;
          await tx.query("INSERT INTO fee_installments(organization_id, agreement_id, number, due_date, amount) VALUES ($1,$2,$3,$4,$5)",
            [ctx.org.id, f.id, i, addMonths(d.first_due!, i - 1), amount]);
        }
      }
    });
  });
}

export async function setFeeStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(z.object({ id: reqUuid("el acuerdo"), status: enumOf([["vigente", ""], ["terminado", ""], ["anulado", ""]] as const, "el estado") }), fd);
    await ctx.db((tx) => tx.query("UPDATE fee_agreements SET status=$2 WHERE id=$1 AND deleted_at IS NULL", [d.id, d.status]));
  });
}

const instSchema = z.object({ agreement_id: reqUuid("el acuerdo"), number: reqInt("El número", 1, 500), due_date: reqDate("La fecha"), amount: reqMoney("El valor"), notes: optStr(500) });
export async function addInstallmentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(instSchema, fd);
    await ctx.db((tx) => tx.query("INSERT INTO fee_installments(organization_id, agreement_id, number, due_date, amount, notes) VALUES ($1,$2,$3,$4,$5,$6)",
      [ctx.org.id, d.agreement_id, d.number, d.due_date, d.amount, d.notes]));
  });
}
export async function removeInstallmentAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const id = String(fd.get("id"));
    await ctx.db(async (tx) => {
      const paid = await tx.query("SELECT 1 FROM incomes WHERE installment_id=$1 AND deleted_at IS NULL AND status='recibido'", [id]);
      if (paid.rowCount) throw new UserError("La cuota tiene pagos registrados; no se puede quitar.");
      await tx.query("UPDATE fee_installments SET deleted_at = now() WHERE id=$1", [id]);
    });
  });
}

export async function deleteFeeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    await softDelete(ctx, "fee_agreements", String(fd.get("id")));
  });
}

// ---------- Cuentas de cobro ----------
const invSchema = z.object({
  agreement_id: optUuid(), client_id: optUuid(), case_id: optUuid(), matter_id: optUuid(), concept: reqStr("El concepto", 500),
  amount: reqMoney("El valor"), issued_on: reqDate("La fecha de emisión"), due_on: optDate(), external_number: optStr(60), notes: optStr(),
}).superRefine((d, c) => { if (d.due_on && d.due_on < d.issued_on) c.addIssue({ code: "custom", path: ["due_on"], message: "El vencimiento no puede ser anterior a la emisión." }); });

export async function createInvoiceAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(invSchema, fd);
    await ctx.db(async (tx) => {
      if (d.agreement_id) {
        const { rows: [a] } = await tx.query("SELECT client_id, case_id, matter_id FROM fee_agreements WHERE id=$1 AND deleted_at IS NULL", [d.agreement_id]);
        if (!a) throw new UserError("El acuerdo de honorarios no existe.");
        d.client_id ??= a.client_id; d.case_id ??= a.case_id; d.matter_id ??= a.matter_id;
      }
      await links(tx, d);
      await tx.query(`INSERT INTO invoices(organization_id, agreement_id, client_id, matter_id, concept, amount, issued_on, due_on, external_number, notes, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [ctx.org.id, d.agreement_id, d.client_id, d.matter_id, d.concept, d.amount, d.issued_on, d.due_on, d.external_number, d.notes, ctx.user.id]);
    });
  });
}
export async function voidInvoiceAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    if (!ctx.can("records.delete")) throw new UserError("Su rol no permite anular cuentas de cobro.");
    await ctx.db((tx) => tx.query("UPDATE invoices SET status='anulada' WHERE id=$1", [String(fd.get("id"))]));
  });
}

// ---------- Ingresos ----------
const incSchema = z.object({
  kind: enumOf(INCOME_KINDS, "el tipo de ingreso"), concept: reqStr("El concepto", 500), amount: reqMoney("El valor"),
  received_on: reqDate("La fecha"), client_id: optUuid(), case_id: optUuid(), matter_id: optUuid(), agreement_id: optUuid(),
  installment_id: optUuid(), invoice_id: optUuid(), payment_method: enumOf(PAYMENT_METHODS, "el medio de pago"), notes: optStr(),
});

export async function createIncomeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(incSchema, fd);
    await ctx.db(async (tx) => {
      if (d.installment_id) {
        const { rows: [i] } = await tx.query("SELECT agreement_id FROM fee_installments WHERE id=$1 AND deleted_at IS NULL", [d.installment_id]);
        if (!i) throw new UserError("La cuota no existe.");
        d.agreement_id = i.agreement_id;
      }
      if (d.agreement_id) {
        const { rows: [a] } = await tx.query("SELECT client_id, case_id, matter_id FROM fee_agreements WHERE id=$1 AND deleted_at IS NULL", [d.agreement_id]);
        if (!a) throw new UserError("El acuerdo de honorarios no existe.");
        d.client_id ??= a.client_id; d.case_id ??= a.case_id; d.matter_id ??= a.matter_id;
      }
      if (d.invoice_id) {
        const { rows: [inv] } = await tx.query("SELECT client_id, matter_id FROM invoices WHERE id=$1 AND status='emitida'", [d.invoice_id]);
        if (!inv) throw new UserError("La cuenta de cobro no existe o está anulada.");
        d.client_id ??= inv.client_id; d.matter_id ??= inv.matter_id;
      }
      await links(tx, d);
      const rid = await receipt(ctx, tx, fd, `Comprobante de ingreso: ${d.concept}`, d);
      await tx.query(`INSERT INTO incomes(organization_id, kind, concept, amount, received_on, client_id, case_id, matter_id, agreement_id, installment_id, invoice_id, payment_method, receipt_document_id, notes, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [ctx.org.id, d.kind, d.concept, d.amount, d.received_on, d.client_id, d.case_id, d.matter_id, d.agreement_id, d.installment_id, d.invoice_id, d.payment_method, rid, d.notes, ctx.user.id]);
    });
  });
}

export async function voidIncomeAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    if (!ctx.can("records.delete")) throw new UserError("Su rol no permite anular ingresos.");
    await ctx.db((tx) => tx.query("UPDATE incomes SET status='anulado' WHERE id=$1 AND deleted_at IS NULL", [String(fd.get("id"))]));
  });
}

// ---------- Gastos ----------
const expSchema = z.object({
  category: enumOf(EXPENSE_CATEGORIES, "la categoría"), concept: reqStr("El concepto", 500), amount: reqMoney("El valor"),
  spent_on: reqDate("La fecha"), client_id: optUuid(), case_id: optUuid(), matter_id: optUuid(), responsible_id: optUuid(),
  status: enumOf(EXPENSE_STATUSES, "el estado"), reimbursable: bool(), notes: optStr(),
});
export async function createExpenseAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(expSchema, fd);
    await ctx.db(async (tx) => {
      await links(tx, d, false);
      const rid = await receipt(ctx, tx, fd, `Comprobante de gasto: ${d.concept}`, d);
      await tx.query(`INSERT INTO expenses(organization_id, category, concept, amount, spent_on, client_id, case_id, matter_id, responsible_id, status, reimbursable, receipt_document_id, notes, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [ctx.org.id, d.category, d.concept, d.amount, d.spent_on, d.client_id, d.case_id, d.matter_id, d.responsible_id ?? ctx.user.id, d.status, d.reimbursable, rid, d.notes, ctx.user.id]);
    });
  });
}
export async function setExpenseStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("finance.manage");
    const d = parseForm(z.object({ id: reqUuid("el gasto"), status: enumOf(EXPENSE_STATUSES, "el estado") }), fd);
    if (d.status === "anulado" && !ctx.can("records.delete")) throw new UserError("Su rol no permite anular gastos.");
    await ctx.db((tx) => tx.query("UPDATE expenses SET status=$2 WHERE id=$1 AND deleted_at IS NULL", [d.id, d.status]));
  });
}
