import { requireContext } from "@/lib/context";
import { query } from "@/lib/db";
import { Sidebar, type NavItem } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { priorityAlerts } from "@/server/alerts";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireContext();
  const s = await getSession();
  if (s?.mustChangePassword) redirect("/cambiar-clave");
  const [alerts, orgs] = await Promise.all([
    priorityAlerts(ctx, 30),
    query<{ organization_id: string; organization_name: string }>("SELECT organization_id, organization_name FROM user_organizations($1)", [ctx.user.id]),
  ]);
  const c = ctx.can;
  const items: NavItem[] = [
    { href: "/dashboard", label: "Panel general", icon: "LayoutDashboard" },
    ...(c("clients.view") ? [{ href: "/clientes", label: "Clientes", icon: "Users", group: "Gestión jurídica" } as NavItem] : []),
    { href: "/casos", label: "Casos", icon: "Briefcase", group: "Gestión jurídica" },
    { href: "/expedientes", label: "Expedientes", icon: "FolderOpen", group: "Gestión jurídica" },
    { href: "/agenda", label: "Agenda", icon: "CalendarDays", group: "Gestión jurídica" },
    { href: "/terminos", label: "Términos", icon: "Timer", group: "Gestión jurídica" },
    { href: "/tareas", label: "Tareas", icon: "ListChecks", group: "Gestión jurídica" },
    ...(c("documents.view") ? [{ href: "/documentos", label: "Documentos", icon: "FileText", group: "Gestión jurídica" } as NavItem] : []),
    ...(c("finance.view") ? [{ href: "/finanzas", label: "Finanzas", icon: "Wallet", group: "Administración" } as NavItem] : []),
    ...(c("reports.view") ? [{ href: "/informes", label: "Informes", icon: "BarChart3", group: "Administración" } as NavItem] : []),
    ...(c("org.manage") || c("terms.configure") ? [{ href: "/configuracion", label: "Configuración", icon: "Settings", group: "Administración" } as NavItem] : []),
    ...(c("audit.view") ? [{ href: "/auditoria", label: "Auditoría", icon: "ShieldCheck", group: "Administración" } as NavItem] : []),
  ];
  return (
    <div className="min-h-dvh">
      <Sidebar items={items} orgName={ctx.org.name} />
      <div className="lg:pl-64">
        <Topbar user={ctx.user} role={ctx.role.name} alerts={alerts} orgs={orgs} currentOrg={ctx.org.id} isDemo={ctx.org.isDemo} />
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
