"use client";
import { ActionForm, Field, Grid, Input, SubmitButton } from "@/components/ui/form";
import { createOrganizationAction } from "@/actions/auth";
export function OnboardingForm() {
  return (
    <ActionForm action={createOrganizationAction} onSuccess="none">
      <Field name="orgName" label="Nombre del despacho o firma" required><Input name="orgName" /></Field>
      <Grid>
        <Field name="nit" label="NIT"><Input name="nit" /></Field>
        <Field name="city" label="Ciudad"><Input name="city" /></Field>
      </Grid>
      <SubmitButton className="w-full">Crear organización</SubmitButton>
    </ActionForm>
  );
}
