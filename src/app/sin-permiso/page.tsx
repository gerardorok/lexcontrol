import Link from "next/link";
import { ShieldAlert } from "lucide-react";
export default function NoPermission() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="card max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-amber-500" />
        <h1 className="mt-4 text-lg font-semibold">Acceso restringido</h1>
        <p className="mt-2 text-sm text-slate-500">Su rol no tiene permiso para ver esta sección. Si lo necesita, solicítelo al administrador de su organización.</p>
        <Link href="/dashboard" className="link mt-6 inline-block text-sm">Volver al panel</Link>
      </div>
    </div>
  );
}
