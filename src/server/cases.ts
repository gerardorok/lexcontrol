import "server-only";
import type { AppContext } from "@/lib/context";
import { one, rows } from "@/lib/db";
import { listParams } from "./common";

export async function listCases(ctx: AppContext, sp: Record<string, string | undefined>) {
  const p = listParams(sp, { code: "k.code", title: "k.title", client: "c.full_name", opened: "k.opened_at", created: "k.created_at" }, "created");
  return ctx.db(async (tx) => {
    const where = `k.deleted_at IS NULL AND app_can_see_case(k.id)
      AND ($1::text IS NULL OR k.title ILIKE '%'||$1||'%' OR k.code ILIKE '%'||$1||'%' OR c.full_name ILIKE '%'||$1||'%')
      AND ($2::text IS NULL OR k.status = $2) AND ($3::text IS NULL OR k.specialty = $3)
      AND ($4::uuid IS NULL OR k.responsible_id = $4) AND ($5::uuid IS NULL OR k.client_id = $5)`;
    const args = [p.q, sp.status || null, sp.specialty || null, sp.responsible || null, sp.client || null];
    const data = await rows<any>(tx, `SELECT k.*, c.full_name AS client_name, u.full_name AS responsible_name,
        (SELECT count(*) FROM matters m WHERE m.case_id = k.id AND m.deleted_at IS NULL)::int AS n_matters
      FROM cases k JOIN clients c ON c.id = k.client_id LEFT JOIN users u ON u.id = k.responsible_id
      WHERE ${where} ORDER BY ${p.orderBy} LIMIT ${p.pageSize} OFFSET ${p.offset}`, args);
    const [{ n }] = await rows<any>(tx, `SELECT count(*)::int n FROM cases k JOIN clients c ON c.id = k.client_id WHERE ${where}`, args);
    return { data, total: n as number, ...p };
  });
}

export async function getCase(ctx: AppContext, id: string) {
  return ctx.db(async (tx) => {
    const kase = await one<any>(tx, `SELECT k.*, c.full_name AS client_name, c.code AS client_code, u.full_name AS responsible_name
      FROM cases k JOIN clients c ON c.id = k.client_id LEFT JOIN users u ON u.id = k.responsible_id
      WHERE k.id = $1 AND k.deleted_at IS NULL AND app_can_see_case(k.id)`, [id]);
    if (!kase) return null;
    const matters = await rows<any>(tx, `SELECT m.*, s.name AS status_name, s.color, u.full_name AS responsible_name
      FROM matters m JOIN matter_statuses s ON s.id = m.status_id LEFT JOIN users u ON u.id = m.responsible_id
      WHERE m.case_id = $1 AND m.deleted_at IS NULL AND app_can_see_matter(m.id) ORDER BY m.created_at`, [id]);
    const tasks = await rows<any>(tx, `SELECT t.*, u.full_name AS responsible_name FROM tasks t LEFT JOIN users u ON u.id = t.responsible_id
      WHERE t.deleted_at IS NULL AND (t.case_id = $1 OR t.matter_id IN (SELECT id FROM matters WHERE case_id = $1)) AND app_can_see_matter(t.matter_id)
      ORDER BY (t.status IN ('completada','cancelada')), t.due_date NULLS LAST LIMIT 100`, [id]);
    const finance = ctx.can("finance.view") ? await one<any>(tx, `SELECT
        (SELECT coalesce(sum(agreed_amount),0) FROM fee_agreements f WHERE f.deleted_at IS NULL AND f.status <> 'anulado' AND (f.case_id = $1 OR f.matter_id IN (SELECT id FROM matters WHERE case_id=$1))) AS agreed,
        (SELECT coalesce(sum(amount),0) FROM incomes i WHERE i.deleted_at IS NULL AND i.status='recibido' AND i.kind <> 'reembolso_gasto' AND (i.case_id = $1 OR i.matter_id IN (SELECT id FROM matters WHERE case_id=$1))) AS collected,
        (SELECT coalesce(sum(amount),0) FROM incomes i WHERE i.deleted_at IS NULL AND i.status='recibido' AND (i.case_id = $1 OR i.matter_id IN (SELECT id FROM matters WHERE case_id=$1))) AS income_total,
        (SELECT coalesce(sum(amount),0) FROM expenses e WHERE e.deleted_at IS NULL AND e.status='pagado' AND (e.case_id = $1 OR e.matter_id IN (SELECT id FROM matters WHERE case_id=$1))) AS expenses`, [id]) : null;
    const activity = await rows<any>(tx, `SELECT a.*, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.record_id = $1 OR (a.table_name = 'matters' AND a.new_data->>'case_id' = $1) ORDER BY a.created_at DESC LIMIT 50`, [id]);
    return { kase, matters, tasks, finance, activity };
  });
}
