"use client";
import { ActionForm, Field, Input, SubmitButton } from "@/components/ui/form";
import { loginAction } from "@/actions/auth";
export function LoginForm() {
  return (
    <ActionForm action={loginAction} onSuccess="none">
      <Field name="email" label="Correo electrónico"><Input name="email" type="email" autoComplete="email" required autoFocus /></Field>
      <Field name="password" label="Contraseña"><Input name="password" type="password" autoComplete="current-password" required /></Field>
      <SubmitButton className="w-full">Ingresar</SubmitButton>
    </ActionForm>
  );
}
