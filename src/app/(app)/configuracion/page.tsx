import { Plus, CalendarPlus } from "lucide-react";
import { redirect } from "next/navigation";
import { requireContext } from "@/lib/context";
import { rows } from "@/lib/db";
import type { SP } from "@/server/common";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Table, TBody, THead, Tabs, Alert } from "@/components/ui";
import { ActionForm, Checkbox, Field, FormActions, Grid, Input, Select, SubmitButton, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { ActionButton } from "@/components/ui/confirm";
import { addMemberAction, addNonWorkingAction, removeNonWorkingAction, saveRoleAction, saveRuleAction, saveStatusAction, seedYearAction, updateAlertSettingsAction, updateMemberAction, updateOrgAction } from "@/actions/settings";
import { PERMISSIONS, ALL_PERMISSIONS } from "@/lib/permissions";
import { COUNT_TYPES, JURISDICTIONS, NON_WORKING_KINDS, START_RULES, UNITS, label } from "@/lib/constants";
import { date, dateTime } from "@/lib/format";
export const metadata = { title: "Configuración" };

const COLORS = ["slate", "sky", "blue", "indigo", "cyan", "violet", "amber", "orange", "teal", "rose", "emerald", "zinc"];

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext();
  if (!ctx.can("org.manage") && !ctx.can("terms.configure")) redirect("/sin-permiso");
  const sp = await searchParams;
  const tabs = [
    ...(ctx.can("org.manage") ? [{ key: "organizacion", label: "Organización" }, { key: "usuarios", label: "Usuarios" }, { key: "roles", label: "Roles y permisos" }, { key: "estados", label: "Estados procesales" }] : []),
    ...(ctx.can("terms.configure") ? [{ key: "reglas", label: "Reglas de términos" }, { key: "calendario", label: "Calendario judicial" }, { key: "alertas", label: "Alertas y semáforo" }] : []),
  ].map((t) => ({ ...t, href: `/configuracion?tab=${t.key}` }));
  const tab = tabs.some((t) => t.key === sp.tab) ? sp.tab! : tabs[0].key;
  const year = Number(sp.year) || Number(new Date().toISOString().slice(0, 4));

  const data = await ctx.db(async (tx) => ({
    roles: await rows<any>(tx, "SELECT * FROM roles ORDER BY is_system DESC, name"),
    members: tab === "usuarios" ? await rows<any>(tx, `SELECT m.*, u.full_name, u.email, u.last_login_at, r.name AS role_name FROM memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id ORDER BY m.is_active DESC, u.full_name`) : [],
    statuses: tab === "estados" ? await rows<any>(tx, `SELECT s.*, (SELECT count(*) FROM matters m WHERE m.status_id = s.id AND m.deleted_at IS NULL)::int n FROM matter_statuses s ORDER BY sort_order`) : [],
    rules: tab === "reglas" ? await rows<any>(tx, "SELECT * FROM term_rules ORDER BY is_active DESC, name") : [],
    nonWorking: tab === "calendario" ? await rows<any>(tx, "SELECT * FROM non_working_days WHERE date_to >= $1 AND date_from <= $2 ORDER BY date_from", [`${year}-01-01`, `${year}-12-31`]) : [],
  }));
  const roleOpts = data.roles.map((r) => [r.id, r.name] as [string, string]);
  const s = ctx.org.settings;

  return (
    <>
      <PageHeader title="Configuración" subtitle={ctx.org.name} />
      <Tabs tabs={tabs} active={tab} />

      {tab === "organizacion" && (
        <Card className="max-w-2xl p-6">
          <ActionForm action={updateOrgAction} onSuccess="none">
            <Field name="name" label="Nombre del despacho o firma" required><Input name="name" defaultValue={ctx.org.name} /></Field>
            <Grid><Field name="nit" label="NIT"><Input name="nit" defaultValue={ctx.org.nit ?? ""} /></Field><Field name="city" label="Ciudad"><Input name="city" defaultValue={ctx.org.city ?? ""} /></Field></Grid>
            <FormActions><SubmitButton>Guardar</SubmitButton></FormActions>
          </ActionForm>
        </Card>
      )}

      {tab === "usuarios" && (
        <Card>
          <CardHeader title="Usuarios de la organización" subtitle="Ajuste el rol y, si lo requiere, conceda o restrinja permisos individuales (p. ej. ocultar finanzas a un usuario)."
            actions={<Modal title="Agregar usuario" trigger={<><Plus className="size-4" />Agregar usuario</>}>
              <ActionForm action={addMemberAction} onSuccess="none">
                <Alert tone="blue">Si el correo ya tiene cuenta en LEXCONTROL, se vincula a su organización. Si no, se crea con una contraseña temporal que deberá cambiar al ingresar. Entréguela por un canal seguro.</Alert>
                <Field name="full_name" label="Nombre completo" required><Input name="full_name" /></Field>
                <Field name="email" label="Correo electrónico" required><Input name="email" type="email" /></Field>
                <Grid><Field name="role_id" label="Rol" required><Select name="role_id" options={roleOpts} defaultValue={data.roles.find((r) => r.key === "abogado")?.id} /></Field>
                  <Field name="password" label="Contraseña temporal" hint="Solo para usuarios nuevos."><Input name="password" type="text" autoComplete="off" /></Field></Grid>
                <FormActions><SubmitButton>Agregar</SubmitButton></FormActions>
              </ActionForm>
            </Modal>} />
          <Table><THead><th className="th">Usuario</th><th className="th">Rol</th><th className="th">Ajustes individuales</th><th className="th">Último ingreso</th><th className="th">Estado</th><th className="th"></th></THead>
            <TBody>{data.members.map((m) => (
              <tr key={m.user_id} className={m.is_active ? "" : "opacity-60"}>
                <td className="td"><span className="font-medium">{m.full_name}</span>{m.user_id === ctx.user.id && <Badge className="ml-1">Usted</Badge>}<div className="text-xs text-slate-500">{m.email}</div></td>
                <td className="td">{m.role_name}</td>
                <td className="td text-xs">{m.extra_permissions.map((p: string) => <Badge key={p} tone="green" className="mr-1">+{p}</Badge>)}{m.revoked_permissions.map((p: string) => <Badge key={p} tone="red" className="mr-1">−{p}</Badge>)}{!m.extra_permissions.length && !m.revoked_permissions.length && "—"}</td>
                <td className="td text-xs">{m.last_login_at ? dateTime(m.last_login_at) : "Nunca"}</td>
                <td className="td"><Badge tone={m.is_active ? "green" : "zinc"}>{m.is_active ? "Activo" : "Inactivo"}</Badge></td>
                <td className="td text-right">
                  <Modal title={`Editar acceso: ${m.full_name}`} size="lg" triggerVariant="secondary" trigger="Editar" triggerClassName="!px-2.5 !py-1.5 !text-xs">
                    <ActionForm action={updateMemberAction}>
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <Grid><Field name="role_id" label="Rol" required><Select name="role_id" options={roleOpts} defaultValue={m.role_id} /></Field>
                        <Field label="Estado"><Checkbox name="is_active" defaultChecked={m.is_active} label="Usuario activo (desactivarlo cierra sus sesiones)" /></Field></Grid>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <fieldset><legend className="label">Conceder además</legend><div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
                          {ALL_PERMISSIONS.map((p) => <Checkbox key={p} name="extra" value={p} defaultChecked={m.extra_permissions.includes(p)} label={<span className="text-xs">{PERMISSIONS[p]}</span>} />)}</div></fieldset>
                        <fieldset><legend className="label">Restringir (aunque el rol lo permita)</legend><div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
                          {ALL_PERMISSIONS.map((p) => <Checkbox key={p} name="revoked" value={p} defaultChecked={m.revoked_permissions.includes(p)} label={<span className="text-xs">{PERMISSIONS[p]}</span>} />)}</div></fieldset>
                      </div>
                      <FormActions><SubmitButton>Guardar</SubmitButton></FormActions>
                    </ActionForm>
                  </Modal>
                </td>
              </tr>))}</TBody></Table>
        </Card>
      )}

      {tab === "roles" && (
        <div className="space-y-4">
          <div className="flex justify-end"><Modal title="Nuevo rol" size="lg" trigger={<><Plus className="size-4" />Nuevo rol</>}><RoleForm /></Modal></div>
          <Card className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50"><tr><th className="th sticky left-0 bg-slate-50">Permiso</th>{data.roles.map((r) => <th key={r.id} className="th text-center">{r.name}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{ALL_PERMISSIONS.map((p) => (
                <tr key={p}><td className="td sticky left-0 bg-white"><span className="font-mono text-[11px] text-slate-500">{p}</span><div>{PERMISSIONS[p]}</div></td>
                  {data.roles.map((r) => <td key={r.id} className="td text-center">{r.permissions.includes(p) ? <span className="text-emerald-600">●</span> : <span className="text-slate-300">○</span>}</td>)}</tr>))}
                <tr><td className="td sticky left-0 bg-white"></td>{data.roles.map((r) => <td key={r.id} className="td text-center">
                  <Modal title={`Editar rol: ${r.name}`} size="lg" triggerVariant="secondary" trigger="Editar" triggerClassName="!px-2 !py-1 !text-xs"><RoleForm role={r} /></Modal></td>)}</tr>
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === "estados" && (
        <Card>
          <CardHeader title="Estados procesales" subtitle="Renombrar o desactivar un estado no altera el historial: cada cambio guarda el nombre vigente en su momento."
            actions={<Modal title="Nuevo estado" trigger={<><Plus className="size-4" />Nuevo estado</>}><StatusForm next={data.statuses.length + 1} /></Modal>} />
          <Table><THead><th className="th">Orden</th><th className="th">Estado</th><th className="th">Cuenta como terminado</th><th className="th">Expedientes</th><th className="th">Activo</th><th className="th"></th></THead>
            <TBody>{data.statuses.map((st) => (
              <tr key={st.id} className={st.is_active ? "" : "opacity-50"}><td className="td">{st.sort_order}</td><td className="td"><Badge tone={st.color}>{st.name}</Badge></td>
                <td className="td">{st.is_terminal ? "Sí" : "No"}</td><td className="td">{st.n}</td><td className="td">{st.is_active ? "Sí" : "No"}</td>
                <td className="td text-right"><Modal title="Editar estado" triggerVariant="secondary" trigger="Editar" triggerClassName="!px-2.5 !py-1.5 !text-xs"><StatusForm s={st} /></Modal></td></tr>))}</TBody></Table>
        </Card>
      )}

      {tab === "reglas" && (
        <Card>
          <CardHeader title="Reglas de términos" subtitle="Defina duración, unidad, tipo de conteo y fundamento. Las plantillas iniciales están marcadas 'por verificar' hasta que su despacho las revise."
            actions={<Modal title="Nueva regla" size="lg" trigger={<><Plus className="size-4" />Nueva regla</>}><RuleForm /></Modal>} />
          {data.rules.length === 0 ? <EmptyState title="Sin reglas" /> : (
            <Table><THead><th className="th">Regla</th><th className="th">Cómputo</th><th className="th">Fundamento</th><th className="th">Estado</th><th className="th"></th></THead>
              <TBody>{data.rules.map((r) => (
                <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                  <td className="td"><span className="font-medium">{r.name}</span><div className="text-xs text-slate-500">{[r.jurisdiction, r.procedure].filter(Boolean).join(" · ")}</div></td>
                  <td className="td text-xs">{r.duration} {label(UNITS, r.unit).toLowerCase()} · {label(COUNT_TYPES, r.count_type).toLowerCase()}<div className="text-slate-500">{label(START_RULES, r.start_rule)}{r.extend_if_non_working ? " · traslada si vence en inhábil" : ""}</div></td>
                  <td className="td text-xs">{r.legal_basis}</td>
                  <td className="td">{!r.is_active ? <Badge tone="zinc">Inactiva</Badge> : r.requires_review ? <Badge tone="amber">Por verificar</Badge> : <Badge tone="green">Verificada</Badge>}</td>
                  <td className="td text-right"><Modal title="Editar regla" size="lg" triggerVariant="secondary" trigger="Editar" triggerClassName="!px-2.5 !py-1.5 !text-xs"><RuleForm r={r} /></Modal></td>
                </tr>))}</TBody></Table>)}
        </Card>
      )}

      {tab === "calendario" && (
        <Card>
          <CardHeader title={`Días no hábiles y suspensiones · ${year}`} subtitle="Festivos y vacancia judicial se cargan como sugerencia; verifique los acuerdos del Consejo Superior de la Judicatura y del despacho."
            actions={<>
              <a className="link text-xs" href={`/configuracion?tab=calendario&year=${year - 1}`}>← {year - 1}</a>
              <a className="link text-xs" href={`/configuracion?tab=calendario&year=${year + 1}`}>{year + 1} →</a>
              <ActionButton action={seedYearAction} fields={{ year: String(year) }} title="Cargar festivos nacionales y vacancia sugerida"><CalendarPlus className="size-3.5" />Cargar festivos {year}</ActionButton>
              <Modal title="Agregar día no hábil o suspensión" trigger={<><Plus className="size-4" />Agregar</>}>
                <ActionForm action={addNonWorkingAction}>
                  <Grid><Field name="date_from" label="Desde" required><Input type="date" name="date_from" /></Field><Field name="date_to" label="Hasta" required><Input type="date" name="date_to" /></Field></Grid>
                  <Grid><Field name="kind" label="Tipo" required><Select name="kind" options={NON_WORKING_KINDS} /></Field>
                    <Field name="applies_to" label="Afecta" required hint="Las suspensiones de términos afectan todos los tipos de conteo."><Select name="applies_to" options={[["todos", "Días hábiles y judiciales"], ["judicial", "Solo días judiciales"]]} /></Field></Grid>
                  <Field name="jurisdiction" label="Jurisdicción"><Select name="jurisdiction" placeholder="Todas" options={JURISDICTIONS} /></Field>
                  <Field name="description" label="Descripción" required><Input name="description" placeholder="Ej. Cierre extraordinario Juzgado 5 Civil" /></Field>
                  <Field name="source" label="Fuente (acuerdo, circular, decreto)"><Input name="source" /></Field>
                  <FormActions><SubmitButton>Agregar</SubmitButton></FormActions>
                </ActionForm>
              </Modal>
            </>} />
          {data.nonWorking.length === 0 ? <EmptyState title={`Sin días no hábiles registrados para ${year}`} description="Cargue los festivos nacionales con el botón superior." /> : (
            <Table><THead><th className="th">Fecha(s)</th><th className="th">Descripción</th><th className="th">Tipo</th><th className="th">Afecta</th><th className="th">Fuente</th><th className="th"></th></THead>
              <TBody>{data.nonWorking.map((n) => (
                <tr key={n.id}><td className="td whitespace-nowrap">{date(n.date_from)}{n.date_to !== n.date_from && <> – {date(n.date_to)}</>}</td><td className="td">{n.description}{n.jurisdiction && <div className="text-xs text-slate-500">{n.jurisdiction}</div>}</td>
                  <td className="td"><Badge tone={n.kind === "festivo" ? "blue" : n.kind === "suspension_terminos" ? "red" : "amber"}>{label(NON_WORKING_KINDS, n.kind)}</Badge></td>
                  <td className="td text-xs">{n.kind === "suspension_terminos" ? "Todo cómputo" : n.applies_to === "todos" ? "Hábiles y judiciales" : "Solo judiciales"}</td>
                  <td className="td text-xs text-slate-500">{n.source}</td>
                  <td className="td text-right"><ActionButton action={removeNonWorkingAction} fields={{ id: n.id }} variant="ghost" confirm="¿Quitar este día del calendario? Los términos ya guardados no se recalculan.">Quitar</ActionButton></td></tr>))}</TBody></Table>)}
        </Card>
      )}

      {tab === "alertas" && (
        <Card className="max-w-2xl p-6">
          <ActionForm action={updateAlertSettingsAction} onSuccess="none">
            <Grid>
              <Field name="term_warning_days" label="Amarillo: faltan como máximo (días)" required><Input name="term_warning_days" type="number" defaultValue={s.term_warning_days} /></Field>
              <Field name="term_critical_days" label="Rojo: faltan como máximo (días)" required hint="Los vencidos siempre se muestran en rojo."><Input name="term_critical_days" type="number" defaultValue={s.term_critical_days} /></Field>
            </Grid>
            <Field name="term_alert_offsets" label="Alertas (días antes del vencimiento)" hint="Separadas por comas. 0 = el día del vencimiento; −1 = incluir vencidos. Ej. 10, 5, 3, 1, 0, -1">
              <Input name="term_alert_offsets" defaultValue={s.term_alert_offsets.join(", ")} /></Field>
            <p className="text-xs text-slate-500">Las alertas se muestran en el panel y en la campana de notificaciones. El envío por correo o push requiere un servicio de mensajería que aún no está integrado.</p>
            <FormActions><SubmitButton>Guardar</SubmitButton></FormActions>
          </ActionForm>
        </Card>
      )}
    </>
  );
}

function RoleForm({ role }: { role?: any }) {
  return (
    <ActionForm action={saveRoleAction}>
      {role && <input type="hidden" name="id" value={role.id} />}
      <Grid><Field name="name" label="Nombre" required><Input name="name" defaultValue={role?.name} /></Field><Field name="description" label="Descripción"><Input name="description" defaultValue={role?.description ?? ""} /></Field></Grid>
      <fieldset><legend className="label">Permisos</legend>
        <div className="grid gap-1.5 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">{ALL_PERMISSIONS.map((p) => <Checkbox key={p} name="permissions" value={p} defaultChecked={role?.permissions.includes(p)} label={<span className="text-xs">{PERMISSIONS[p]}</span>} />)}</div>
      </fieldset>
      <FormActions><SubmitButton>Guardar rol</SubmitButton></FormActions>
    </ActionForm>
  );
}
function StatusForm({ s, next }: { s?: any; next?: number }) {
  return (
    <ActionForm action={saveStatusAction}>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field name="name" label="Nombre" required><Input name="name" defaultValue={s?.name} /></Field>
      <Grid><Field name="color" label="Color" required><Select name="color" defaultValue={s?.color ?? "slate"} options={COLORS} /></Field><Field name="sort_order" label="Orden" required><Input name="sort_order" type="number" defaultValue={s?.sort_order ?? next} /></Field></Grid>
      <Checkbox name="is_terminal" defaultChecked={s?.is_terminal} label="Cuenta como expediente terminado" />
      {s && <Checkbox name="is_active" defaultChecked={s.is_active} label="Activo (disponible para nuevos cambios de estado)" />}
      <FormActions><SubmitButton>Guardar</SubmitButton></FormActions>
    </ActionForm>
  );
}
function RuleForm({ r }: { r?: any }) {
  return (
    <ActionForm action={saveRuleAction}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <Field name="name" label="Nombre de la regla" required><Input name="name" defaultValue={r?.name} /></Field>
      <Grid><Field name="jurisdiction" label="Jurisdicción"><Select name="jurisdiction" defaultValue={r?.jurisdiction ?? ""} placeholder="Todas" options={JURISDICTIONS} /></Field><Field name="procedure" label="Procedimiento"><Input name="procedure" defaultValue={r?.procedure ?? ""} /></Field></Grid>
      <Grid cols={4}>
        <Field name="duration" label="Duración" required><Input name="duration" type="number" defaultValue={r?.duration} /></Field>
        <Field name="unit" label="Unidad" required><Select name="unit" defaultValue={r?.unit ?? "dias"} options={UNITS} /></Field>
        <Field name="count_type" label="Conteo" required><Select name="count_type" defaultValue={r?.count_type ?? "habiles"} options={COUNT_TYPES} /></Field>
        <Field name="start_rule" label="Inicio" required><Select name="start_rule" defaultValue={r?.start_rule ?? "dia_siguiente"} options={START_RULES} /></Field>
      </Grid>
      <Checkbox name="extend_if_non_working" defaultChecked={r ? r.extend_if_non_working : true} label="Si vence en día no hábil, trasladar al siguiente hábil" />
      <Field name="legal_basis" label="Norma o fundamento jurídico" required><Input name="legal_basis" defaultValue={r?.legal_basis ?? ""} /></Field>
      <Field name="notes" label="Notas"><Textarea name="notes" rows={2} defaultValue={r?.notes ?? ""} /></Field>
      <Checkbox name="verified" defaultChecked={r ? !r.requires_review : false} label="Regla verificada por el despacho (norma vigente y cómputo correcto)" />
      <Checkbox name="is_active" defaultChecked={r ? r.is_active : true} label="Activa" />
      <FormActions><SubmitButton>Guardar regla</SubmitButton></FormActions>
    </ActionForm>
  );
}
