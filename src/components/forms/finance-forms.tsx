"use client";
import { useMemo, useState } from "react";
import { ActionForm, Checkbox, Field, FormActions, Grid, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, FEE_TYPES, INCOME_KINDS, PAYMENT_METHODS } from "@/lib/constants";
import { todayBogota } from "@/lib/terms/dates";
import type { ActionResult } from "@/lib/actions";
type Act = (p: ActionResult, fd: FormData) => Promise<ActionResult>;
type Opts = [string, string][];

const receiptField = (
  <Field name="receipt" label="Comprobante (opcional)" hint="PDF, JPG o PNG. Se guarda en el repositorio documental.">
    <input type="file" name="receipt" accept=".pdf,.jpg,.jpeg,.png" className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" />
  </Field>
);

function Links({ clients, matters, matterId }: { clients?: Opts; matters?: Opts; matterId?: string }) {
  if (matterId) return <input type="hidden" name="matter_id" value={matterId} />;
  return (
    <Grid>
      <Field name="matter_id" label="Expediente" hint="El cliente y el caso se toman del expediente."><Select name="matter_id" placeholder="Ninguno" options={matters ?? []} /></Field>
      <Field name="client_id" label="Cliente"><Select name="client_id" placeholder="Seleccione…" options={clients ?? []} /></Field>
    </Grid>
  );
}

export function FeeForm({ action, clients, matters, matterId }: { action: Act; clients?: Opts; matters?: Opts; matterId?: string }) {
  const [type, setType] = useState("fijo");
  return (
    <ActionForm action={action}>
      <Links clients={clients} matters={matters} matterId={matterId} />
      <Field name="description" label="Descripción del acuerdo" required><Input name="description" placeholder="Ej. Honorarios proceso verbal de responsabilidad civil" /></Field>
      <Grid cols={3}>
        <Field name="fee_type" label="Modalidad" required><Select name="fee_type" value={type} onChange={(e) => setType(e.target.value)} options={FEE_TYPES} /></Field>
        <Field name="agreed_amount" label="Valor pactado (COP)" required hint={type === "cuota_litis" ? "Valor estimado del honorario por resultado." : undefined}><Input name="agreed_amount" inputMode="decimal" /></Field>
        <Field name="agreed_on" label="Fecha del acuerdo" required><Input type="date" name="agreed_on" defaultValue={todayBogota()} /></Field>
      </Grid>
      {(type === "cuota_litis" || type === "mixto") && <Field name="success_percent" label="Porcentaje sobre el resultado (%)"><Input name="success_percent" inputMode="decimal" /></Field>}
      <Grid>
        <Field name="installments" label="Número de cuotas" hint="0 = sin plan de pagos. Las cuotas se generan mensualmente."><Input name="installments" type="number" min={0} max={120} defaultValue={0} /></Field>
        <Field name="first_due" label="Fecha de la primera cuota"><Input type="date" name="first_due" /></Field>
      </Grid>
      <Field name="notes" label="Observaciones"><Textarea name="notes" rows={2} /></Field>
      <FormActions><SubmitButton>Registrar honorarios</SubmitButton></FormActions>
    </ActionForm>
  );
}

export interface AgreementOpt { id: string; label: string; installments: { id: string; label: string }[] }
export function IncomeForm({ action, clients, matters, matterId, agreements = [], invoices = [] }: { action: Act; clients?: Opts; matters?: Opts; matterId?: string; agreements?: AgreementOpt[]; invoices?: Opts }) {
  const [ag, setAg] = useState("");
  const inst = useMemo(() => agreements.find((a) => a.id === ag)?.installments ?? [], [ag, agreements]);
  return (
    <ActionForm action={action}>
      <Grid>
        <Field name="kind" label="Tipo de ingreso" required><Select name="kind" defaultValue="pago_parcial" options={INCOME_KINDS} /></Field>
        <Field name="payment_method" label="Medio de pago" required><Select name="payment_method" options={PAYMENT_METHODS} /></Field>
      </Grid>
      <Field name="concept" label="Concepto" required><Input name="concept" /></Field>
      <Grid>
        <Field name="amount" label="Valor recibido (COP)" required><Input name="amount" inputMode="decimal" /></Field>
        <Field name="received_on" label="Fecha de recepción" required><Input type="date" name="received_on" defaultValue={todayBogota()} max={todayBogota()} /></Field>
      </Grid>
      <Links clients={clients} matters={matters} matterId={matterId} />
      {agreements.length > 0 && (
        <Grid>
          <Field name="agreement_id" label="Abono a honorarios pactados"><select name="agreement_id" className="input" value={ag} onChange={(e) => setAg(e.target.value)}><option value="">No aplica</option>{agreements.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></Field>
          {inst.length > 0 && <Field name="installment_id" label="Cuota"><Select name="installment_id" placeholder="Sin cuota específica" options={inst.map((i) => [i.id, i.label] as [string, string])} /></Field>}
        </Grid>
      )}
      {invoices.length > 0 && <Field name="invoice_id" label="Cuenta de cobro"><Select name="invoice_id" placeholder="No aplica" options={invoices} /></Field>}
      {receiptField}
      <Field name="notes" label="Observaciones"><Textarea name="notes" rows={2} /></Field>
      <FormActions><SubmitButton>Registrar ingreso</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function ExpenseForm({ action, clients, matters, matterId, members }: { action: Act; clients?: Opts; matters?: Opts; matterId?: string; members: Opts }) {
  return (
    <ActionForm action={action}>
      <Grid>
        <Field name="category" label="Categoría" required><Select name="category" options={EXPENSE_CATEGORIES} /></Field>
        <Field name="status" label="Estado" required><Select name="status" options={EXPENSE_STATUSES.filter(([k]) => k !== "anulado")} /></Field>
      </Grid>
      <Field name="concept" label="Concepto" required><Input name="concept" /></Field>
      <Grid cols={3}>
        <Field name="amount" label="Valor (COP)" required><Input name="amount" inputMode="decimal" /></Field>
        <Field name="spent_on" label="Fecha" required><Input type="date" name="spent_on" defaultValue={todayBogota()} /></Field>
        <Field name="responsible_id" label="Responsable"><Select name="responsible_id" placeholder="Yo mismo" options={members} /></Field>
      </Grid>
      {matterId ? <input type="hidden" name="matter_id" value={matterId} /> : (
        <Grid>
          <Field name="matter_id" label="Expediente relacionado"><Select name="matter_id" placeholder="Gasto general del despacho" options={matters ?? []} /></Field>
          <Field name="client_id" label="Cliente"><Select name="client_id" placeholder="Ninguno" options={clients ?? []} /></Field>
        </Grid>
      )}
      <Checkbox name="reimbursable" label="Gasto reembolsable por el cliente" />
      {receiptField}
      <Field name="notes" label="Observaciones"><Textarea name="notes" rows={2} /></Field>
      <FormActions><SubmitButton>Registrar gasto</SubmitButton></FormActions>
    </ActionForm>
  );
}

export function InvoiceForm({ action, clients, matters, matterId, agreements = [] }: { action: Act; clients?: Opts; matters?: Opts; matterId?: string; agreements?: AgreementOpt[] }) {
  return (
    <ActionForm action={action}>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Registro interno de honorarios facturados (cuenta de cobro). Si emite factura electrónica DIAN desde su software de facturación, registre aquí su número.</p>
      {agreements.length > 0 && <Field name="agreement_id" label="Acuerdo de honorarios"><Select name="agreement_id" placeholder="No aplica" options={agreements.map((a) => [a.id, a.label] as [string, string])} /></Field>}
      <Links clients={clients} matters={matters} matterId={matterId} />
      <Field name="concept" label="Concepto" required><Input name="concept" /></Field>
      <Grid cols={3}>
        <Field name="amount" label="Valor (COP)" required><Input name="amount" inputMode="decimal" /></Field>
        <Field name="issued_on" label="Fecha de emisión" required><Input type="date" name="issued_on" defaultValue={todayBogota()} /></Field>
        <Field name="due_on" label="Fecha de vencimiento"><Input type="date" name="due_on" /></Field>
      </Grid>
      <Field name="external_number" label="N.º de factura electrónica (si aplica)"><Input name="external_number" /></Field>
      <FormActions><SubmitButton>Registrar cuenta de cobro</SubmitButton></FormActions>
    </ActionForm>
  );
}
