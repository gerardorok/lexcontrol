import "server-only";
import type { AppContext } from "@/lib/context";
import { one, rows } from "@/lib/db";
import { listParams } from "./common";

export async function listClients(ctx: AppContext, sp: Record<string, string | undefined>) {
  const p = listParams(sp, { code: "c.code", name: "c.full_name", created: "c.created_at", city: "c.city", cases: "n_cases" }, "created");
  return ctx.db(async (tx) => {
    const where = `c.deleted_at IS NULL
      AND ($1::text IS NULL OR c.full_name ILIKE '%'||$1||'%' OR c.id_number ILIKE '%'||$1||'%' OR c.code ILIKE '%'||$1||'%' OR c.email ILIKE '%'||$1||'%')
      AND ($2::text IS NULL OR c.status = $2) AND ($3::text IS NULL OR c.person_type = $3)`;
    const args = [p.q, sp.status || null, sp.type || null];
    const data = await rows<any>(tx, `SELECT c.*, (SELECT count(*) FROM cases k WHERE k.client_id = c.id AND k.deleted_at IS NULL)::int AS n_cases
      FROM clients c WHERE ${where} ORDER BY ${p.orderBy} LIMIT ${p.pageSize} OFFSET ${p.offset}`, args);
    const [{ n }] = await rows<any>(tx, `SELECT count(*)::int n FROM clients c WHERE ${where}`, args);
    return { data, total: n as number, ...p };
  });
}

export async function getClient(ctx: AppContext, id: string) {
  return ctx.db(async (tx) => {
    const client = await one<any>(tx, `SELECT c.*, u.full_name AS created_by_name FROM clients c LEFT JOIN users u ON u.id = c.created_by WHERE c.id = $1 AND c.deleted_at IS NULL`, [id]);
    if (!client) return null;
    const cases = await rows<any>(tx, `SELECT k.*, u.full_name AS responsible_name,
        (SELECT count(*) FROM matters m WHERE m.case_id = k.id AND m.deleted_at IS NULL)::int AS n_matters
      FROM cases k LEFT JOIN users u ON u.id = k.responsible_id
      WHERE k.client_id = $1 AND k.deleted_at IS NULL AND app_can_see_case(k.id) ORDER BY k.created_at DESC`, [id]);
    const matters = await rows<any>(tx, `SELECT m.id, m.code, m.filing_number, m.authority, m.specialty, s.name AS status_name, s.color, k.title AS case_title
      FROM matters m JOIN cases k ON k.id = m.case_id JOIN matter_statuses s ON s.id = m.status_id
      WHERE k.client_id = $1 AND m.deleted_at IS NULL AND app_can_see_matter(m.id) ORDER BY m.created_at DESC`, [id]);
    const documents = ctx.can("documents.view") ? await rows<any>(tx, `SELECT d.id, d.title, d.category, d.created_at, v.original_name, v.size_bytes
      FROM documents d LEFT JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
      LEFT JOIN cases k ON k.id = d.case_id LEFT JOIN matters m ON m.id = d.matter_id LEFT JOIN cases k2 ON k2.id = m.case_id
      WHERE d.deleted_at IS NULL AND (d.client_id = $1 OR k.client_id = $1 OR k2.client_id = $1) AND app_can_see_matter(d.matter_id)
      ORDER BY d.created_at DESC LIMIT 100`, [id]) : [];
    const finance = ctx.can("finance.view") ? await one<any>(tx, `SELECT
        (SELECT coalesce(sum(agreed_amount),0) FROM fee_agreements WHERE client_id = $1 AND deleted_at IS NULL AND status <> 'anulado' AND app_can_see_matter(matter_id)) AS agreed,
        (SELECT coalesce(sum(amount),0) FROM invoices WHERE client_id = $1 AND status = 'emitida' AND app_can_see_matter(matter_id)) AS invoiced,
        (SELECT coalesce(sum(amount),0) FROM incomes WHERE client_id = $1 AND deleted_at IS NULL AND status = 'recibido' AND kind <> 'reembolso_gasto' AND app_can_see_matter(matter_id)) AS collected,
        (SELECT coalesce(sum(amount),0) FROM incomes WHERE client_id = $1 AND deleted_at IS NULL AND status = 'recibido' AND app_can_see_matter(matter_id)) AS income_total,
        (SELECT coalesce(sum(e.amount),0) FROM expenses e LEFT JOIN matters m ON m.id = e.matter_id LEFT JOIN cases k ON k.id = coalesce(e.case_id, m.case_id)
           WHERE (e.client_id = $1 OR k.client_id = $1) AND e.deleted_at IS NULL AND e.status = 'pagado' AND app_can_see_matter(e.matter_id)) AS expenses`, [id]) : null;
    const activity = await rows<any>(tx, `SELECT a.*, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.record_id = $1 OR (a.table_name IN ('cases','matters') AND a.new_data->>'client_id' = $1)
      ORDER BY a.created_at DESC LIMIT 50`, [id]);
    return { client, cases, matters, documents, finance, activity };
  });
}
