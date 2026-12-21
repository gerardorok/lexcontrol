import { requireSession } from "@/lib/auth/session";
import { Logo } from "@/components/brand/logo";
import { PasswordForm } from "@/components/forms/password-form";
export default async function ForceChange() {
  await requireSession();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="card w-full max-w-md p-8">
        <Logo />
        <h1 className="mt-6 text-lg font-semibold">Cambie su contraseña temporal</h1>
        <p className="mt-1 text-sm text-slate-500">Por seguridad, defina una contraseña personal antes de continuar.</p>
        <div className="mt-6"><PasswordForm redirectTo="/dashboard" /></div>
      </div>
    </div>
  );
}
