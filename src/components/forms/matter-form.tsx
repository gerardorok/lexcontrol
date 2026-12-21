"use client";
import { ActionForm, Field, FormActions, Grid, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { JURISDICTIONS, MATTER_TYPES, SPECIALTIES } from "@/lib/constants";
import type { ActionResult } from "@/lib/actions";

export function MatterForm({ action, defaults = {}, cases, statuses, members, isNew }: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; defaults?: Record<string, any>;
  cases: [string, string][]; statuses: [string, string][]; members: [string, string][]; isNew?: boolean;
}) {
  return (
    <ActionForm action={action}>
      {isNew && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">El código <span className="font-mono">EXP-AAAA-NNN</span> se asigna automáticamente al guardar y no puede modificarse.</p>}
      <Field name="case_id" label="Caso relacionado" required><Select name="case_id" defaultValue={defaults.case_id ?? ""} placeholder="Seleccione el caso…" options={cases} /></Field>
      <Grid cols={3}>
        <Field name="matter_type" label="Tipo de expediente" required><Select name="matter_type" defaultValue={defaults.matter_type ?? "judicial"} options={MATTER_TYPES} /></Field>
        <Field name="jurisdiction" label="Jurisdicción"><Select name="jurisdiction" defaultValue={defaults.jurisdiction ?? ""} placeholder="—" options={JURISDICTIONS} /></Field>
        <Field name="specialty" label="Especialidad" required><Select name="specialty" defaultValue={defaults.specialty ?? ""} placeholder="Seleccione…" options={SPECIALTIES} /></Field>
      </Grid>
      <Grid>
        <Field name="process_type" label="Tipo de proceso"><Input name="process_type" defaultValue={defaults.process_type} placeholder="Ej. Verbal, ejecutivo, nulidad y restablecimiento…" /></Field>
        <Field name="filing_number" label="Número de radicación oficial" hint="Ej. 11001310300120260012300"><Input name="filing_number" defaultValue={defaults.filing_number} className="font-mono" /></Field>
      </Grid>
      <Field name="authority" label="Despacho judicial o autoridad"><Input name="authority" defaultValue={defaults.authority} placeholder="Ej. Juzgado 1 Civil del Circuito de Bogotá" /></Field>
      <Grid>
        <Field name="plaintiff" label="Demandante / solicitante"><Textarea rows={2} name="plaintiff" defaultValue={defaults.plaintiff} /></Field>
        <Field name="defendant" label="Demandado / contraparte"><Textarea rows={2} name="defendant" defaultValue={defaults.defendant} /></Field>
      </Grid>
      <Field name="attorneys" label="Apoderados"><Input name="attorneys" defaultValue={defaults.attorneys} /></Field>
      <Grid cols={3}>
        <Field name="filed_at" label="Fecha de presentación"><Input type="date" name="filed_at" defaultValue={defaults.filed_at ?? ""} /></Field>
        <Field name="admitted_at" label="Fecha de admisión"><Input type="date" name="admitted_at" defaultValue={defaults.admitted_at ?? ""} /></Field>
        <Field name="amount" label="Cuantía (COP)"><Input name="amount" inputMode="decimal" defaultValue={defaults.amount ?? ""} placeholder="0" /></Field>
      </Grid>
      <Grid>
        <Field name="status_id" label="Estado procesal" required><Select name="status_id" defaultValue={defaults.status_id ?? statuses[0]?.[0]} options={statuses} /></Field>
        <Field name="responsible_id" label="Abogado responsable"><Select name="responsible_id" defaultValue={defaults.responsible_id ?? ""} placeholder="Sin asignar" options={members} /></Field>
      </Grid>
      <Field name="notes" label="Observaciones"><Textarea name="notes" defaultValue={defaults.notes} /></Field>
      <FormActions><SubmitButton>{isNew ? "Crear expediente" : "Guardar cambios"}</SubmitButton></FormActions>
    </ActionForm>
  );
}
