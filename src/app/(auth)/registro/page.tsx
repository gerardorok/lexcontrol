import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { RegisterForm } from "./form";
export const metadata = { title: "Crear cuenta" };

export default async function RegisterPage() {
  if (await getSession()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold text-slate-900">Cree su cuenta</h1>
      <p className="mt-1 text-sm text-slate-500">Registre su usuario y su despacho o firma. Usted será el administrador.</p>
      <div className="mt-8"><RegisterForm /></div>
      <p className="mt-6 text-sm text-slate-500">¿Ya tiene cuenta? <Link href="/login" className="link">Inicie sesión</Link></p>
    </>
  );
}
