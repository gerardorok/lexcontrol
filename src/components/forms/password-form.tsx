"use client";
import { ActionForm, Field, FormActions, Input, SubmitButton } from "@/components/ui/form";
import { changePasswordAction } from "@/actions/auth";
export function PasswordForm({ redirectTo }: { redirectTo?: string }) {
  return (
    <ActionForm action={changePasswordAction} onSuccess="reset" successMessage="Contraseña actualizada.">
      <Field name="current" label="Contraseña actual" required><Input name="current" type="password" autoComplete="current-password" /></Field>
      <Field name="password" label="Nueva contraseña" required hint="Mínimo 10 caracteres, con letras y números."><Input name="password" type="password" autoComplete="new-password" /></Field>
      <Field name="password2" label="Confirmar nueva contraseña" required><Input name="password2" type="password" autoComplete="new-password" /></Field>
      <FormActions><SubmitButton>Cambiar contraseña</SubmitButton></FormActions>
      {redirectTo && <a href={redirectTo} className="block text-center text-sm text-navy-700 hover:underline">Continuar al panel →</a>}
    </ActionForm>
  );
}
