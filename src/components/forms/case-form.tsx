"use client";
import { ActionForm, Field, FormActions, Grid, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { CASE_STATUSES, SPECIALTIES } from "@/lib/constants";
import { todayBogota } from "@/lib/terms/dates";
import type { ActionResult } from "@/lib/actions";

export function CaseForm({ action, defaults = {}, clients, members }: {
  action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; defaults?: Record<string, any>;
  clients: [string, string][]; members: [string, string][];
}) {
  return (
    <ActionForm action={action}>
      <Field name="client_id" label="Cliente" required>
        <Select name="client_id" defaultValue={defaults.client_id ?? ""} placeholder="Seleccione el cliente…" options={clients} />
      </Field>
      <Field name="title" label="Nombre del asunto" required><Input name="title" defaultValue={defaults.title} placeholder="Ej. Reclamación indemnización accidente de tránsito" /></Field>
      <Field name="description" label="Descripción"><Textarea name="description" defaultValue={defaults.description} /></Field>
      <Grid>
        <Field name="specialty" label="Especialidad jurídica" required><Select name="specialty" defaultValue={defaults.specialty ?? ""} placeholder="Seleccione…" options={SPECIALTIES} /></Field>
        <Field name="action_type" label="Tipo de actuación"><Input name="action_type" defaultValue={defaults.action_type} placeholder="Ej. Demanda, defensa, asesoría, tutela…" /></Field>
      </Grid>
      <Grid cols={3}>
        <Field name="responsible_id" label="Abogado responsable"><Select name="responsible_id" defaultValue={defaults.responsible_id ?? ""} placeholder="Sin asignar" options={members} /></Field>
        <Field name="opened_at" label="Fecha de apertura" required><Input type="date" name="opened_at" defaultValue={defaults.opened_at ?? todayBogota()} /></Field>
        <Field name="status" label="Estado general" required><Select name="status" defaultValue={defaults.status ?? "abierto"} options={CASE_STATUSES} /></Field>
      </Grid>
      <Field name="notes" label="Observaciones"><Textarea name="notes" defaultValue={defaults.notes} /></Field>
      <FormActions><SubmitButton>Guardar caso</SubmitButton></FormActions>
    </ActionForm>
  );
}
