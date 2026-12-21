"use server";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { query } from "@/lib/db";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { bool, enumOf, optStr, reqDate, reqInt, reqStr, reqUuid } from "@/lib/validation";
import { COUNT_TYPES, NON_WORKING_KINDS, START_RULES, UNITS } from "@/lib/constants";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { hashPassword, passwordPolicyError } from "@/lib/auth/password";
import { seedCalendarYear } from "@/server/org-bootstrap";

const perms = z.preprocess((v) => (v == null ? [] : Array.isArray(v) ? v : [v]), z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])));

// ---------- Organización ----------
export async function updateOrgAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("org.manage");
    const d = parseForm(z.object({ name: reqStr("El nombre", 200), nit: optStr(30), city: optStr(100) }), fd);
    await ctx.db((tx) => tx.query("UPDATE organizations SET name=$2, nit=$3, city=$4 WHERE id=$1", [ctx.org.id, d.name, d.nit, d.city]));
    return { ok: true, message: "Datos actualizados." };
  });
}

export async function updateAlertSettingsAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("terms.configure");
    const d = parseForm(z.object({
      term_warning_days: reqInt("El umbral amarillo", 1, 60), term_critical_days: reqInt("El umbral rojo", 0, 30),
      term_alert_offsets: z.preprocess((v) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean).map(Number), z.array(z.number().int().min(-30).max(60)).min(1, "Indique al menos una alerta.").max(12)),
    }).refine((x) => x.term_critical_days < x.term_warning_days, { path: ["term_critical_days"], message: "El umbral rojo debe ser menor que el amarillo." }), fd);
    const offsets = [...new Set(d.term_alert_offsets)].sort((a, b) => b - a);
    await ctx.db((tx) => tx.query("UPDATE organizations SET settings = settings || $2::jsonb WHERE id=$1", [ctx.org.id, JSON.stringify({ ...d, term_alert_offsets: offsets })]));
    return { ok: true, message: "Umbrales actualizados." };
  });
}

// ---------- Usuarios ----------
export async function addMemberAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("org.manage");
    const d = parseForm(z.object({
      email: z.preprocess((v) => String(v ?? "").trim().toLowerCase(), z.email("Correo no válido.")), full_name: reqStr("El nombre", 160),
      role_id: reqUuid("el rol"), password: z.string().max(200).optional(),
    }), fd);
    const [existing] = await query<{ id: string }>("SELECT find_user_by_email($1) AS id", [d.email]);
    let userId = existing?.id;
    if (!userId) {
      const err = passwordPolicyError(d.password ?? "");
      if (err) return { ok: false, error: "Revise los campos marcados.", fieldErrors: { password: `Contraseña temporal: ${err}` } };
      const [u] = await query<{ id: string }>("INSERT INTO users(email, full_name, password_hash, must_change_password) VALUES ($1,$2,$3,true) RETURNING id", [d.email, d.full_name, await hashPassword(d.password!)]);
      userId = u.id;
    }
    await ctx.db(async (tx) => {
      const r = await tx.query("SELECT 1 FROM roles WHERE id=$1", [d.role_id]);
      if (!r.rowCount) throw new UserError("Rol no válido.");
      const ex = await tx.query("SELECT is_active FROM memberships WHERE user_id=$1", [userId]);
      if (ex.rowCount) throw new UserError("El usuario ya pertenece a la organización.");
      await tx.query("INSERT INTO memberships(organization_id, user_id, role_id) VALUES ($1,$2,$3)", [ctx.org.id, userId, d.role_id]);
    });
    return { ok: true, message: existing?.id ? "Usuario existente vinculado a la organización." : "Usuario creado. Deberá cambiar la contraseña temporal en su primer ingreso." };
  });
}

async function assertAdminsRemain(tx: any, userId: string, roleId: string | null, active: boolean) {
  const { rows } = await tx.query(`SELECT count(*)::int n FROM memberships m JOIN roles r ON r.id = m.role_id
    WHERE m.is_active AND 'org.manage' = ANY(r.permissions) AND NOT ('org.manage' = ANY(m.revoked_permissions)) AND m.user_id <> $1`, [userId]);
  const newRoleAdmin = roleId ? (await tx.query("SELECT 'org.manage' = ANY(permissions) a FROM roles WHERE id=$1", [roleId])).rows[0]?.a : false;
  if (rows[0].n === 0 && (!active || !newRoleAdmin)) throw new UserError("Debe quedar al menos un administrador activo en la organización.");
}

export async function updateMemberAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("org.manage");
    const d = parseForm(z.object({ user_id: reqUuid("el usuario"), role_id: reqUuid("el rol"), is_active: bool(), extra: perms, revoked: perms }), fd);
    await ctx.db(async (tx) => {
      await assertAdminsRemain(tx, d.user_id, d.role_id, d.is_active);
      const r = await tx.query("UPDATE memberships SET role_id=$2, is_active=$3, extra_permissions=$4, revoked_permissions=$5 WHERE user_id=$1", [d.user_id, d.role_id, d.is_active, d.extra, d.revoked]);
      if (!r.rowCount) throw new UserError("Usuario no encontrado.");
      if (!d.is_active) await query("UPDATE sessions SET revoked_at = now() WHERE user_id=$1 AND organization_id=$2 AND revoked_at IS NULL", [d.user_id, ctx.org.id]);
    });
    return { ok: true, message: "Usuario actualizado." };
  });
}

// ---------- Roles ----------
export async function saveRoleAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("org.manage");
    const d = parseForm(z.object({ id: z.preprocess((v) => v || undefined, z.uuid().optional()), name: reqStr("El nombre", 80), description: optStr(300), permissions: perms }), fd);
    await ctx.db(async (tx) => {
      if (d.id) {
        const { rows: [r] } = await tx.query("SELECT key FROM roles WHERE id=$1", [d.id]);
        if (!r) throw new UserError("Rol no encontrado.");
        if (r.key === "admin" && !d.permissions.includes("org.manage")) throw new UserError("El rol Administrador debe conservar el permiso de administrar la organización.");
        await tx.query("UPDATE roles SET name=$2, description=$3, permissions=$4 WHERE id=$1", [d.id, d.name, d.description, d.permissions]);
      } else {
        const key = "custom_" + d.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").slice(0, 40) + "_" + Date.now().toString(36);
        await tx.query("INSERT INTO roles(organization_id, key, name, description, permissions) VALUES ($1,$2,$3,$4,$5)", [ctx.org.id, key, d.name, d.description, d.permissions]);
      }
    });
    return { ok: true, message: "Rol guardado." };
  });
}

// ---------- Estados procesales ----------
export async function saveStatusAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("org.manage");
    const d = parseForm(z.object({ id: z.preprocess((v) => v || undefined, z.uuid().optional()), name: reqStr("El nombre", 60), color: reqStr("El color", 20), sort_order: reqInt("El orden", 0, 999), is_terminal: bool(), is_active: bool() }), fd);
    await ctx.db(async (tx) => {
      if (d.id) {
        if (!d.is_active) {
          const used = await tx.query("SELECT 1 FROM matters WHERE status_id=$1 AND deleted_at IS NULL LIMIT 1", [d.id]);
          if (used.rowCount) throw new UserError("Hay expedientes en este estado. Cámbielos antes de desactivarlo.");
        }
        await tx.query("UPDATE matter_statuses SET name=$2, color=$3, sort_order=$4, is_terminal=$5, is_active=$6 WHERE id=$1", [d.id, d.name, d.color, d.sort_order, d.is_terminal, d.is_active]);
      } else {
        await tx.query("INSERT INTO matter_statuses(organization_id, name, color, sort_order, is_terminal, is_active) VALUES ($1,$2,$3,$4,$5,true)", [ctx.org.id, d.name, d.color, d.sort_order, d.is_terminal]);
      }
    });
  });
}

// ---------- Reglas de términos ----------
export async function saveRuleAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("terms.configure");
    const d = parseForm(z.object({
      id: z.preprocess((v) => v || undefined, z.uuid().optional()), name: reqStr("El nombre", 200), jurisdiction: optStr(120), procedure: optStr(160),
      duration: reqInt("La duración"), unit: enumOf(UNITS, "la unidad"), count_type: enumOf(COUNT_TYPES, "el tipo de conteo"), start_rule: enumOf(START_RULES, "el inicio"),
      extend_if_non_working: bool(), legal_basis: reqStr("El fundamento jurídico", 500), notes: optStr(), verified: bool(), is_active: bool(),
    }), fd);
    const vals = [d.name, d.jurisdiction, d.procedure, d.duration, d.unit, d.count_type, d.start_rule, d.extend_if_non_working, d.legal_basis, d.notes, !d.verified];
    await ctx.db(async (tx) => {
      if (d.id) await tx.query(`UPDATE term_rules SET name=$2, jurisdiction=$3, procedure=$4, duration=$5, unit=$6, count_type=$7, start_rule=$8, extend_if_non_working=$9, legal_basis=$10, notes=$11, requires_review=$12, is_active=$13 WHERE id=$1`, [d.id, ...vals, d.is_active]);
      else await tx.query(`INSERT INTO term_rules(organization_id, name, jurisdiction, procedure, duration, unit, count_type, start_rule, extend_if_non_working, legal_basis, notes, requires_review, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, [ctx.org.id, ...vals, ctx.user.id]);
    });
  });
}

// ---------- Calendario de días no hábiles ----------
export async function addNonWorkingAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("terms.configure");
    const d = parseForm(z.object({ date_from: reqDate("La fecha inicial"), date_to: reqDate("La fecha final"), kind: enumOf(NON_WORKING_KINDS, "el tipo"),
      applies_to: enumOf([["todos", ""], ["judicial", ""]] as const, "el alcance"), jurisdiction: optStr(120), description: reqStr("La descripción", 250), source: optStr(300) })
      .refine((x) => x.date_to >= x.date_from, { path: ["date_to"], message: "La fecha final debe ser posterior a la inicial." }), fd);
    await ctx.db((tx) => tx.query(`INSERT INTO non_working_days(organization_id, date_from, date_to, kind, applies_to, jurisdiction, description, source, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [ctx.org.id, d.date_from, d.date_to, d.kind, d.applies_to, d.jurisdiction, d.description, d.source, ctx.user.id]));
  });
}
export async function removeNonWorkingAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("terms.configure");
    await ctx.db((tx) => tx.query("DELETE FROM non_working_days WHERE id=$1", [String(fd.get("id"))]));
  });
}
export async function seedYearAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("terms.configure");
    const year = Number(fd.get("year"));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new UserError("Año no válido.");
    await ctx.db((tx) => seedCalendarYear(tx, ctx.org.id, ctx.user.id, year));
  });
}
