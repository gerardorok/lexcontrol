import { requireContext } from "@/lib/context";
import { query } from "@/lib/db";
import { Card, CardHeader, DL, PageHeader, Badge } from "@/components/ui";
import { PasswordForm } from "@/components/forms/password-form";
import { PERMISSIONS } from "@/lib/permissions";
import { dateTime } from "@/lib/format";
export const metadata = { title: "Mi perfil" };

export default async function ProfilePage() {
  const ctx = await requireContext();
  const sessions = await query<any>("SELECT created_at, last_seen_at, ip, user_agent FROM sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC LIMIT 10", [ctx.user.id]);
  return (
    <>
      <PageHeader title="Mi perfil y seguridad" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5"><DL cols={1} items={[["Nombre", ctx.user.fullName], ["Correo", ctx.user.email], ["Organización", ctx.org.name], ["Rol", ctx.role.name],
          ["Permisos efectivos", <span key="p" className="flex flex-wrap gap-1">{[...ctx.permissions].map((p) => <Badge key={p}>{PERMISSIONS[p]}</Badge>)}</span>]]} /></Card>
        <Card><CardHeader title="Cambiar contraseña" subtitle="Al cambiarla se cierran sus demás sesiones." /><div className="p-5"><PasswordForm /></div></Card>
        <Card className="lg:col-span-2"><CardHeader title="Sesiones activas" />
          <ul className="divide-y divide-slate-100">{sessions.map((s, i) => <li key={i} className="px-5 py-2.5 text-xs text-slate-600">{dateTime(s.last_seen_at)} · IP {s.ip ?? "—"} · <span className="text-slate-400">{s.user_agent?.slice(0, 90)}</span></li>)}</ul></Card>
      </div>
    </>
  );
}
