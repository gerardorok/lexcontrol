"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { query, withTenant } from "@/lib/db";
import { hashPassword, passwordPolicyError, verifyPassword } from "@/lib/auth/password";
import { createSession, destroySession, getSession, recordAttempt, setSessionOrg, tooManyAttempts } from "@/lib/auth/session";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { optStr, reqStr } from "@/lib/validation";
import { bootstrapOrganization } from "@/server/org-bootstrap";

const emailSchema = z.preprocess((v) => String(v ?? "").trim().toLowerCase(), z.email("Correo electrónico no válido.").max(200));

const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Ingrese la contraseña.").max(200) });

export async function loginAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const { email, password } = parseForm(loginSchema, fd);
    if (await tooManyAttempts(email)) throw new UserError("Demasiados intentos fallidos. Espere 15 minutos e intente de nuevo.");
    const [u] = await query<any>("SELECT id, password_hash, is_active FROM users WHERE email = $1", [email]);
    const ok = u && u.is_active && (await verifyPassword(password, u.password_hash));
    await recordAttempt(email, !!ok);
    if (!ok) throw new UserError("Correo o contraseña incorrectos.");
    const orgs = await query<{ organization_id: string }>("SELECT organization_id FROM user_organizations($1)", [u.id]);
    await query("UPDATE users SET last_login_at = now() WHERE id = $1", [u.id]);
    await createSession(u.id, orgs[0]?.organization_id ?? null);
    redirect(orgs.length ? "/dashboard" : "/onboarding");
  });
}

const orgFields = {
  orgName: reqStr("El nombre del despacho o firma", 200),
  nit: optStr(30),
  city: optStr(100),
};

const registerSchema = z.object({
  fullName: reqStr("El nombre", 160),
  email: emailSchema,
  password: z.string().max(200),
  password2: z.string(),
  accept: z.literal("on", { error: "Debe aceptar la política de tratamiento de datos." }),
  ...orgFields,
}).superRefine((d, ctx) => {
  const err = passwordPolicyError(d.password);
  if (err) ctx.addIssue({ code: "custom", path: ["password"], message: err });
  if (d.password !== d.password2) ctx.addIssue({ code: "custom", path: ["password2"], message: "Las contraseñas no coinciden." });
});

async function createOrgFor(userId: string, name: string, nit: string | null, city: string | null) {
  const [o] = await query<{ id: string }>("SELECT create_organization($1,$2,$3,$4) AS id", [userId, name, nit, city]);
  await withTenant({ orgId: o.id, userId, scopeAll: true }, (tx) => bootstrapOrganization(tx, o.id, userId));
  return o.id;
}

export async function registerAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const d = parseForm(registerSchema, fd);
    const [exists] = await query("SELECT 1 FROM users WHERE email = $1", [d.email]);
    if (exists) return { ok: false, fieldErrors: { email: "Ya existe una cuenta con este correo." }, error: "Revise los campos marcados." };
    const [u] = await query<{ id: string }>(
      "INSERT INTO users(email, full_name, password_hash) VALUES ($1,$2,$3) RETURNING id",
      [d.email, d.fullName, await hashPassword(d.password)],
    );
    const orgId = await createOrgFor(u.id, d.orgName, d.nit, d.city);
    await createSession(u.id, orgId);
    redirect("/dashboard");
  });
}

export async function createOrganizationAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const s = await getSession();
    if (!s) redirect("/login");
    const d = parseForm(z.object(orgFields), fd);
    const orgId = await createOrgFor(s.userId, d.orgName, d.nit, d.city);
    await setSessionOrg(s.sessionId, orgId);
    redirect("/dashboard");
  });
}

export async function switchOrganizationAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const s = await getSession();
    if (!s) redirect("/login");
    const orgId = String(fd.get("orgId") ?? "");
    const orgs = await query<{ organization_id: string }>("SELECT organization_id FROM user_organizations($1)", [s.userId]);
    if (!orgs.some((o) => o.organization_id === orgId)) throw new UserError("No pertenece a esa organización.");
    await setSessionOrg(s.sessionId, orgId);
    redirect("/dashboard");
  });
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

const pwSchema = z.object({ current: z.string().min(1, "Ingrese su contraseña actual."), password: z.string(), password2: z.string() })
  .superRefine((d, ctx) => {
    const err = passwordPolicyError(d.password);
    if (err) ctx.addIssue({ code: "custom", path: ["password"], message: err });
    if (d.password !== d.password2) ctx.addIssue({ code: "custom", path: ["password2"], message: "Las contraseñas no coinciden." });
  });

export async function changePasswordAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const s = await getSession();
    if (!s) redirect("/login");
    const d = parseForm(pwSchema, fd);
    const [u] = await query<any>("SELECT password_hash FROM users WHERE id = $1", [s.userId]);
    if (!(await verifyPassword(d.current, u.password_hash))) return { ok: false, fieldErrors: { current: "Contraseña actual incorrecta." }, error: "Revise los campos marcados." };
    await query("UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1", [s.userId, await hashPassword(d.password)]);
    // Cierra las demás sesiones abiertas
    await query("UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL", [s.userId, s.sessionId]);
    return { ok: true, message: "Contraseña actualizada. Se cerraron las demás sesiones." };
  });
}
