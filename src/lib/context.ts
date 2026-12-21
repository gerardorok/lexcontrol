import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSession, clientIp } from "@/lib/auth/session";
import { one, withTenant, type TenantCtx, type Tx } from "@/lib/db";
import { effectivePermissions, type Permission } from "@/lib/permissions";

export interface OrgSettings {
  term_warning_days: number;
  term_critical_days: number;
  term_alert_offsets: number[];
}
export interface AppContext {
  user: { id: string; email: string; fullName: string };
  org: { id: string; name: string; nit: string | null; city: string | null; isDemo: boolean; settings: OrgSettings };
  role: { key: string; name: string };
  permissions: Set<Permission>;
  can: (p: Permission) => boolean;
  tenant: TenantCtx;
  /** Ejecuta fn dentro de una transacción aislada por organización. */
  db: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;
}

export class ForbiddenError extends Error {
  constructor(msg = "No tiene permiso para realizar esta acción.") { super(msg); }
}

const loadContext = cache(async (): Promise<AppContext | null> => {
  const s = await getSession();
  if (!s || !s.orgId) return null;
  const orgId = s.orgId;
  const ip = await clientIp();
  const base: TenantCtx = { orgId, userId: s.userId, scopeAll: false, ip };
  const data = await withTenant(base, (tx) =>
    one<any>(tx, 
      `SELECT o.id, o.name, o.nit, o.city, o.is_demo, o.settings, r.key AS role_key, r.name AS role_name,
              r.permissions, m.extra_permissions, m.revoked_permissions
         FROM memberships m JOIN roles r ON r.id = m.role_id JOIN organizations o ON o.id = m.organization_id
        WHERE m.user_id = $1 AND m.is_active`,
      [s.userId],
    ),
  );
  if (!data) return null;
  const permissions = effectivePermissions(data.permissions, data.extra_permissions, data.revoked_permissions);
  const tenant: TenantCtx = { ...base, scopeAll: permissions.has("matters.view_all") };
  return {
    user: { id: s.userId, email: s.email, fullName: s.fullName },
    org: { id: data.id, name: data.name, nit: data.nit, city: data.city, isDemo: data.is_demo, settings: data.settings },
    role: { key: data.role_key, name: data.role_name },
    permissions,
    can: (p) => permissions.has(p),
    tenant,
    db: (fn) => withTenant(tenant, fn),
  };
});

/** Para páginas: redirige si no hay sesión u organización. */
export async function requireContext(perm?: Permission): Promise<AppContext> {
  const s = await getSession();
  if (!s) redirect("/login");
  const ctx = await loadContext();
  if (!ctx) redirect("/onboarding");
  if (perm && !ctx.can(perm)) redirect("/sin-permiso");
  return ctx;
}

/** Para acciones de servidor: lanza error si falta permiso. */
export async function actionContext(...perms: Permission[]): Promise<AppContext> {
  const ctx = await loadContext();
  if (!ctx) throw new ForbiddenError("Su sesión expiró. Inicie sesión nuevamente.");
  for (const p of perms) if (!ctx.can(p)) throw new ForbiddenError();
  return ctx;
}
