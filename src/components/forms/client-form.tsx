"use client";
import { useState } from "react";
import { ActionForm, Field, FormActions, Grid, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { CLIENT_STATUSES, DEPARTMENTS, ID_TYPES } from "@/lib/constants";
import type { ActionResult } from "@/lib/actions";

export function ClientForm({ action, defaults = {}, redirectOnCreate }: { action: (p: ActionResult, fd: FormData) => Promise<ActionResult>; defaults?: Record<string, any>; redirectOnCreate?: boolean }) {
  const [type, setType] = useState<string>(defaults.person_type ?? "natural");
  return (
    <ActionForm action={action}>
      {redirectOnCreate && <input type="hidden" name="_redirect" value="1" />}
      <Grid>
        <Field name="person_type" label="Tipo de persona" required>
          <Select name="person_type" value={type} onChange={(e) => setType(e.target.value)} options={[["natural", "Persona natural"], ["juridica", "Persona jurídica"]]} />
        </Field>
        <Field name="status" label="Estado" required><Select name="status" defaultValue={defaults.status ?? "activo"} options={CLIENT_STATUSES} /></Field>
      </Grid>
      <Field name="full_name" label={type === "juridica" ? "Razón social" : "Nombre completo"} required><Input name="full_name" defaultValue={defaults.full_name} /></Field>
      <Grid>
        <Field name="id_type" label="Tipo de identificación" required><Select name="id_type" defaultValue={defaults.id_type ?? (type === "juridica" ? "NIT" : "CC")} key={type} options={ID_TYPES} /></Field>
        <Field name="id_number" label="Número de identificación" required><Input name="id_number" defaultValue={defaults.id_number} inputMode="numeric" /></Field>
      </Grid>
      {type === "juridica" && (
        <Grid>
          <Field name="legal_rep_name" label="Representante legal" required><Input name="legal_rep_name" defaultValue={defaults.legal_rep_name} /></Field>
          <Field name="legal_rep_id" label="Identificación del representante"><Input name="legal_rep_id" defaultValue={defaults.legal_rep_id} /></Field>
        </Grid>
      )}
      <Grid>
        <Field name="phone" label="Teléfono"><Input name="phone" type="tel" defaultValue={defaults.phone} /></Field>
        <Field name="email" label="Correo electrónico"><Input name="email" type="email" defaultValue={defaults.email} /></Field>
      </Grid>
      <Field name="address" label="Dirección"><Input name="address" defaultValue={defaults.address} /></Field>
      <Grid>
        <Field name="city" label="Ciudad / municipio"><Input name="city" defaultValue={defaults.city} /></Field>
        <Field name="department" label="Departamento"><Select name="department" defaultValue={defaults.department ?? ""} placeholder="Seleccione…" options={DEPARTMENTS} /></Field>
      </Grid>
      <Field name="notes" label="Información adicional"><Textarea name="notes" defaultValue={defaults.notes} /></Field>
      <FormActions><SubmitButton>Guardar cliente</SubmitButton></FormActions>
    </ActionForm>
  );
}
