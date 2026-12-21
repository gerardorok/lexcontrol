import "server-only";
import { one, rows, type Tx } from "@/lib/db";
import type { AppContext } from "@/lib/context";
import { UserError } from "@/lib/actions";

export interface Member { user_id: string; full_name: string; email: string; role_name: string; role_key: string }

export async function members(tx: Tx): Promise<Member[]> {
  return rows<Member>(tx, `SELECT m.user_id, u.full_name, u.email, r.name AS role_name, r.key AS role_key
    FROM memberships m JOIN users u ON u.id = m.user_id JOIN roles r ON r.id = m.role_id
    WHERE m.is_active ORDER BY u.full_name`);
}
export const memberOptions = (ms: Member[]) => ms.map((m) => [m.user_id, m.full_name] as [string, string]);

/** Verifica que el expediente exista, no esté eliminado y sea visible para el usuario. */
export async function assertMatter(tx: Tx, matterId: string | null | undefined) {
  if (!matterId) return null;
  const m = await one<any>(tx, "SELECT id, case_id, code FROM matters WHERE id = $1 AND deleted_at IS NULL AND app_can_see_matter(id)", [matterId]);
  if (!m) throw new UserError("El expediente no existe o no tiene acceso a él.");
  return m as { id: string; case_id: string; code: string };
}
export async function assertCase(tx: Tx, caseId: string | null | undefined) {
  if (!caseId) return null;
  const c = await one<any>(tx, "SELECT id, client_id, code FROM cases WHERE id = $1 AND deleted_at IS NULL AND app_can_see_case(id)", [caseId]);
  if (!c) throw new UserError("El caso no existe o no tiene acceso a él.");
  return c as { id: string; client_id: string; code: string };
}

/** Opciones para selectores (respetan alcance del usuario). */
export async function pickers(tx: Tx, which: ("clients" | "cases" | "matters")[]) {
  const out: { clients?: [string, string][]; cases?: [string, string][]; matters?: [string, string][]; matterCase?: Record<string, string>; caseClient?: Record<string, string> } = {};
  if (which.includes("clients")) {
    const r = await rows<any>(tx, "SELECT id, code, full_name FROM clients WHERE deleted_at IS NULL ORDER BY full_name LIMIT 2000");
    out.clients = r.map((x) => [x.id, `${x.full_name} (${x.code})`]);
  }
  if (which.includes("cases")) {
    const r = await rows<any>(tx, "SELECT id, code, title, client_id FROM cases WHERE deleted_at IS NULL AND app_can_see_case(id) ORDER BY created_at DESC LIMIT 2000");
    out.cases = r.map((x) => [x.id, `${x.code} · ${x.title}`]);
    out.caseClient = Object.fromEntries(r.map((x) => [x.id, x.client_id]));
  }
  if (which.includes("matters")) {
    const r = await rows<any>(tx, `SELECT m.id, m.code, m.case_id, c.title FROM matters m JOIN cases c ON c.id = m.case_id
      WHERE m.deleted_at IS NULL AND app_can_see_matter(m.id) ORDER BY m.created_at DESC LIMIT 2000`);
    out.matters = r.map((x) => [x.id, `${x.code} · ${x.title}`]);
    out.matterCase = Object.fromEntries(r.map((x) => [x.id, x.case_id]));
  }
  return out;
}

/** Borrado lógico auditado de un registro jurídico o financiero. */
const SOFT_DELETABLE = new Set(["clients", "cases", "matters", "proceedings", "deadlines", "tasks", "events", "documents", "fee_agreements", "incomes", "expenses"]);
export async function softDelete(ctx: AppContext, table: string, id: string, extraCheck?: (tx: Tx) => Promise<void>) {
  if (!SOFT_DELETABLE.has(table)) throw new UserError("Tabla no permitida.");
  if (!ctx.can("records.delete")) throw new UserError("Su rol no permite eliminar registros. Solicítelo a un administrador.");
  await ctx.db(async (tx) => {
    if (extraCheck) await extraCheck(tx);
    const r = await tx.query(`UPDATE ${table} SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL`, [id, ctx.user.id]);
    if (!r.rowCount) throw new UserError("El registro no existe o ya fue eliminado.");
  });
}

/** Parámetros de listado: búsqueda, orden seguro (lista blanca) y paginación. */
export function listParams(sp: Record<string, string | undefined>, sortable: Record<string, string>, defSort: string, defDir: "asc" | "desc" = "desc") {
  const sortCol = sortable[sp.sort ?? ""] ?? sortable[defSort];
  const dir = sp.sort && sortable[sp.sort] ? (sp.dir === "asc" ? "ASC" : "DESC") : defDir.toUpperCase();
  const page = Math.max(1, Number(sp.page) || 1);
  const pageSize = 25;
  return { orderBy: `${sortCol} ${dir} NULLS LAST`, page, pageSize, offset: (page - 1) * pageSize, q: sp.q?.trim() || null };
}
export type SP = Promise<Record<string, string | undefined>>;
