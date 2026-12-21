import Link from "next/link";
export default function NotFound() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center px-4">
      <div className="text-center"><p className="text-sm font-semibold text-navy-600">404</p><h1 className="mt-2 text-xl font-semibold">Registro no encontrado</h1>
        <p className="mt-2 text-sm text-slate-500">No existe o no tiene permiso para verlo.</p><Link href="/dashboard" className="link mt-6 inline-block text-sm">Volver al panel</Link></div>
    </div>
  );
}
