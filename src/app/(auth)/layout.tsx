import { Logo } from "@/components/brand/logo";
import { ShieldCheck, Scale, CalendarClock } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)", backgroundSize: "48px 48px" }} />
        <div className="relative"><Logo dark /></div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight text-white">La gestión de su práctica jurídica, en un solo lugar.</h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">Clientes, casos, expedientes, términos procesales, agenda, tareas, documentos y finanzas para abogados litigantes y firmas en Colombia.</p>
          <ul className="mt-8 space-y-4 text-sm text-slate-200">
            <li className="flex gap-3"><CalendarClock className="size-5 shrink-0 text-accent" />Términos con reglas configurables y confirmación humana del cálculo.</li>
            <li className="flex gap-3"><Scale className="size-5 shrink-0 text-accent" />Expedientes con consecutivo automático, actuaciones e historial completo.</li>
            <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-accent" />Datos aislados por organización, permisos por rol y auditoría.</li>
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">Tratamiento de datos conforme a la Ley 1581 de 2012 y el Decreto 1074 de 2015.</p>
      </div>
      <div className="flex items-center justify-center bg-white px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo /></div>
          {children}
        </div>
      </div>
    </div>
  );
}
