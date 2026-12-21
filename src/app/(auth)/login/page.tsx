import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { LoginForm } from "./form";
export const metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold text-slate-900">Iniciar sesión</h1>
      <p className="mt-1 text-sm text-slate-500">Ingrese con su cuenta de LEXCONTROL.</p>
      <div className="mt-8"><LoginForm /></div>
      <p className="mt-6 text-sm text-slate-500">¿No tiene cuenta? <Link href="/registro" className="link">Registre su despacho</Link></p>
    </>
  );
}
