import "server-only";
import type { AppContext } from "@/lib/context";
import { one, rows, type Tx } from "@/lib/db";
import { listParams } from "./common";

export async function statuses(tx: Tx, activeOnly = true) {
  return rows<any>(tx, `SELECT * FROM matter_statuses ${activeOnly ? "WHERE is_active" : ""} ORDER BY sort_order, name`);
}

export async function listMatters(ctx: AppContext, sp: Record<string, string | undefined>) {
  const p = listParams(sp, { code: "m.code", client: "c.full_name", status: "s.sort_order", created: "m.created_at", filed: "m.filed_at", authority: "m.authority" }, "created");
  return ctx.db(async (tx) => {
    const where = `m.deleted_at IS NULL AND app_can_see_matter(m.id)
      AND ($1::text IS NULL OR m.code ILIKE '%'||$1||'%' OR m.filing_number ILIKE '%'||$1||'%' OR m.plaintiff ILIKE '%'||$1||'%'
           OR m.defendant ILIKE '%'||$1||'%' OR m.authority ILIKE '%'||$1||'%' OR k.title ILIKE '%'||$1||'%' OR c.full_name ILIKE '%'||$1||'%')
      AND ($2::uuid IS NULL OR m.status_id = $2) AND ($3::text IS NULL OR m.specialty = $3)
      AND ($4::uuid IS NULL OR m.responsible_id = $4) AND ($5::text IS NULL OR m.matter_type = $5)
      AND ($6::text IS NULL OR ($6 = 'activos' AND NOT s.is_terminal) OR ($6 = 'terminados' AND s.is_terminal))
      AND ($7::uuid IS NULL OR m.case_id = $7) AND ($8::uuid IS NULL OR c.id = $8)`;
    const args = [p.q, sp.status || null, sp.specialty || null, sp.responsible || null, sp.type || null, sp.state || null, sp.case || null, sp.client || null];
    const from = `FROM matters m JOIN cases k ON k.id = m.case_id JOIN clients c ON c.id = k.client_id JOIN matter_statuses s ON s.id = m.status_id`;
    const data = await rows<any>(tx, `SELECT m.*, k.title AS case_title, k.code AS case_code, c.full_name AS client_name, s.name AS status_name, s.color, s.is_terminal,
        u.full_name AS responsible_name,
        (SELECT min(coalesce(d.due_date, d.computed_due_date)) FROM deadlines d WHERE d.matter_id = m.id AND d.deleted_at IS NULL AND d.status IN ('por_confirmar','confirmado')) AS next_deadline
      ${from} LEFT JOIN users u ON u.id = m.responsible_id
      WHERE ${where} ORDER BY ${p.orderBy} LIMIT ${p.pageSize} OFFSET ${p.offset}`, args);
    const [{ n }] = await rows<any>(tx, `SELECT count(*)::int n ${from} WHERE ${where}`, args);
    return { data, total: n as number, ...p, statuses: await statuses(tx, false) };
  });
}

export async function getMatter(ctx: AppContext, id: string) {
  return ctx.db(async (tx) => {
    const matter = await one<any>(tx, `SELECT m.*, k.title AS case_title, k.code AS case_code, k.client_id, c.full_name AS client_name, c.code AS client_code,
        s.name AS status_name, s.color, s.is_terminal, u.full_name AS responsible_name, cu.full_name AS created_by_name
      FROM matters m JOIN cases k ON k.id = m.case_id JOIN clients c ON c.id = k.client_id JOIN matter_statuses s ON s.id = m.status_id
      LEFT JOIN users u ON u.id = m.responsible_id LEFT JOIN users cu ON cu.id = m.created_by
      WHERE m.id = $1 AND m.deleted_at IS NULL AND app_can_see_matter(m.id)`, [id]);
    if (!matter) return null;
    const assignees = await rows<any>(tx, `SELECT a.user_id, u.full_name FROM matter_assignees a JOIN users u ON u.id = a.user_id WHERE a.matter_id = $1 ORDER BY u.full_name`, [id]);
    const counts = await one<any>(tx, `SELECT
      (SELECT count(*) FROM proceedings WHERE matter_id=$1 AND deleted_at IS NULL)::int AS proceedings,
      (SELECT count(*) FROM deadlines WHERE matter_id=$1 AND deleted_at IS NULL AND status IN ('por_confirmar','confirmado'))::int AS deadlines,
      (SELECT count(*) FROM events WHERE matter_id=$1 AND deleted_at IS NULL AND starts_at >= now())::int AS events,
      (SELECT count(*) FROM tasks WHERE matter_id=$1 AND deleted_at IS NULL AND status NOT IN ('completada','cancelada'))::int AS tasks,
      (SELECT count(*) FROM documents WHERE matter_id=$1 AND deleted_at IS NULL)::int AS documents`, [id]);
    return { matter, assignees, counts };
  });
}

export async function matterProceedings(tx: Tx, id: string, order: "asc" | "desc" = "desc") {
  return rows<any>(tx, `SELECT p.*, u.full_name AS created_by_name,
      (SELECT json_agg(json_build_object('id', d.id, 'title', d.title)) FROM documents d WHERE d.proceeding_id = p.id AND d.deleted_at IS NULL) AS docs,
      (SELECT count(*) FROM deadlines d WHERE d.proceeding_id = p.id AND d.deleted_at IS NULL)::int AS n_deadlines,
      (SELECT count(*) FROM tasks t WHERE t.proceeding_id = p.id AND t.deleted_at IS NULL)::int AS n_tasks
    FROM proceedings p LEFT JOIN users u ON u.id = p.created_by
    WHERE p.matter_id = $1 AND p.deleted_at IS NULL ORDER BY p.occurred_on ${order === "asc" ? "ASC" : "DESC"}, p.created_at ${order === "asc" ? "ASC" : "DESC"}`, [id]);
}

export async function matterHistory(tx: Tx, id: string) {
  const status = await rows<any>(tx, `SELECT h.*, u.full_name FROM matter_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.matter_id = $1 ORDER BY h.changed_at DESC`, [id]);
  const audit = await rows<any>(tx, `SELECT a.*, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.record_id = $1 OR a.new_data->>'matter_id' = $1 OR a.old_data->>'matter_id' = $1 ORDER BY a.created_at DESC LIMIT 200`, [id]);
  return { status, audit };
}
