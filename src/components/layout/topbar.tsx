import Link from "next/link";
import { Bell, Search, LogOut, KeyRound, Building2, Check } from "lucide-react";
import { Dropdown } from "./dropdown";
import { logoutAction, switchOrganizationAction } from "@/actions/auth";
import { initials } from "@/lib/format";
import type { Alert } from "@/server/alerts";
import { cn } from "@/lib/cn";
import { SwitchOrgButton } from "./switch-org";

const dot = { rojo: "bg-rose-500", amarillo: "bg-amber-400", verde: "bg-emerald-500", gris: "bg-slate-300" };

export function Topbar({ user, role, alerts, orgs, currentOrg, isDemo }: {
  user: { fullName: string; email: string }; role: string; alerts: Alert[];
  orgs: { organization_id: string; organization_name: string }[]; currentOrg: string; isDemo: boolean;
}) {
  const urgent = alerts.filter((a) => a.light === "rojo").length;
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 pl-14 backdrop-blur sm:px-6 lg:pl-6">
      <form action="/buscar" className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input name="q" placeholder="Buscar clientes, expedientes, radicados, documentos…" aria-label="Búsqueda global"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-navy-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy-500/20" />
      </form>
      {isDemo && <span className="hidden rounded-md bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-200 sm:inline">ORGANIZACIÓN DE DEMOSTRACIÓN</span>}
      <div className="ml-auto flex items-center gap-1">
        <Dropdown label="Notificaciones" className="w-[min(24rem,calc(100vw-2rem))]" button={
          <span className="relative"><Bell className="size-5 text-slate-600" />
            {alerts.length > 0 && <span className={cn("absolute -right-1.5 -top-1.5 min-w-4 rounded-full px-1 text-center text-[10px] font-semibold leading-4 text-white", urgent ? "bg-rose-600" : "bg-amber-500")}>{alerts.length > 9 ? "9+" : alerts.length}</span>}
          </span>}>
          <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold">Alertas</div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {alerts.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">Sin alertas pendientes.</li>}
            {alerts.slice(0, 15).map((a, i) => (
              <li key={i}><Link href={a.href} className="flex gap-3 px-4 py-2.5 hover:bg-slate-50">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", dot[a.light])} />
                <span className="min-w-0"><span className="block truncate text-sm text-slate-800">{a.title}</span><span className="block text-xs text-slate-500">{a.detail}</span></span>
              </Link></li>
            ))}
          </ul>
          <Link href="/dashboard#alertas" className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-medium text-navy-600 hover:bg-slate-50">Ver todas en el panel</Link>
        </Dropdown>
        <Dropdown label="Perfil" className="w-72" button={
          <span className="flex size-8 items-center justify-center rounded-full bg-navy-700 text-xs font-semibold text-white">{initials(user.fullName)}</span>}>
          <div className="border-b border-slate-100 px-4 py-3">
            <p className="truncate text-sm font-medium">{user.fullName}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <p className="mt-1 text-xs text-slate-500">{role}</p>
          </div>
          {orgs.length > 1 && (
            <div className="border-b border-slate-100 py-1">
              <p className="px-4 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Organizaciones</p>
              {orgs.map((o) => (
                <SwitchOrgButton key={o.organization_id} action={switchOrganizationAction} orgId={o.organization_id}>
                  <Building2 className="size-4 text-slate-400" /><span className="flex-1 truncate">{o.organization_name}</span>
                  {o.organization_id === currentOrg && <Check className="size-4 text-emerald-600" />}
                </SwitchOrgButton>
              ))}
            </div>
          )}
          <Link href="/perfil" className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-slate-50"><KeyRound className="size-4 text-slate-400" />Mi perfil y seguridad</Link>
          <form action={logoutAction}><button className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-rose-700 hover:bg-slate-50"><LogOut className="size-4" />Cerrar sesión</button></form>
        </Dropdown>
      </div>
    </header>
  );
}
