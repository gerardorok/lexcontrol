"use client";
import { ActionForm, Checkbox, Field, Grid, Input, SubmitButton } from "@/components/ui/form";
import { registerAction } from "@/actions/auth";
export function RegisterForm() {
  return (
    <ActionForm action={registerAction} onSuccess="none">
      <Field name="fullName" label="Nombre completo" required><Input name="fullName" autoComplete="name" /></Field>
      <Field name="email" label="Correo electrónico" required><Input name="email" type="email" autoComplete="email" /></Field>
      <Grid>
        <Field name="password" label="Contraseña" required hint="Mínimo 10 caracteres, con letras y números."><Input name="password" type="password" autoComplete="new-password" /></Field>
        <Field name="password2" label="Confirmar contraseña" required><Input name="password2" type="password" autoComplete="new-password" /></Field>
      </Grid>
      <div className="border-t border-slate-100 pt-4">
        <Field name="orgName" label="Nombre del despacho o firma" required><Input name="orgName" placeholder="Ej. Pérez & Asociados Abogados" /></Field>
      </div>
      <Grid>
        <Field name="nit" label="NIT (opcional)"><Input name="nit" /></Field>
        <Field name="city" label="Ciudad"><Input name="city" /></Field>
      </Grid>
      <Field name="accept" label="Tratamiento de datos">
        <Checkbox name="accept" label="Acepto la política de tratamiento de datos personales (Ley 1581 de 2012) y me comprometo a registrar información de terceros con la autorización correspondiente." />
      </Field>
      <SubmitButton className="w-full">Crear cuenta</SubmitButton>
    </ActionForm>
  );
}
