import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { query } from "@/lib/db";
import { Logo } from "@/components/brand/logo";
import { OnboardingForm } from "./form";
import { logoutAction } from "@/actions/auth";

export default async function Onboarding() {
  const s = await requireSession();
  const orgs = await query("SELECT organization_id FROM user_organizations($1)", [s.userId]);
  if (orgs.length && s.orgId) redirect("/dashboard");
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="card w-full max-w-lg p-8">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold">Configure su organización</h1>
        <p className="mt-1 text-sm text-slate-500">Su cuenta no está vinculada a ningún despacho activo. Cree uno nuevo o solicite a un administrador que lo vincule.</p>
        <div className="mt-6"><OnboardingForm /></div>
        <form action={logoutAction} className="mt-4"><button className="text-sm text-slate-500 hover:underline">Cerrar sesión</button></form>
      </div>
    </div>
  );
}
