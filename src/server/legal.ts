import "server-only";
import { rows, type Tx } from "@/lib/db";

type F = Record<string, string | null | undefined>;
function builder() {
  const args: unknown[] = [];
  const w: string[] = [];
  return { args, w, add: (sql: string, v: unknown) => { args.push(v); w.push(sql.replaceAll("?", `$${args.length}`)); } };
}

export async function listDeadlines(tx: Tx, f: F & { matter?: string; open?: string; from?: string; to?: string; status?: string; responsible?: string; q?: string }) {
  const b = builder();
  b.w.push("d.deleted_at IS NULL", "m.deleted_at IS NULL", "app_can_see_matter(m.id)");
  if (f.matter) b.add("d.matter_id = ?", f.matter);
  if (f.open) b.w.push("d.status IN ('por_confirmar','confirmado')");
  if (f.status) b.add("d.status = ?", f.status);
  if (f.responsible) b.add("d.responsible_id = ?", f.responsible);
  if (f.from) b.add("coalesce(d.due_date, d.computed_due_date) >= ?", f.from);
  if (f.to) b.add("coalesce(d.due_date, d.computed_due_date) <= ?", f.to);
  if (f.q) b.add("(d.title ILIKE '%'||?||'%' OR m.code ILIKE '%'||?||'%')", f.q);
  const where = b.w.join(" AND ");
  return rows<any>(tx, `SELECT d.*, m.code AS matter_code, u.full_name AS responsible_name
    FROM deadlines d JOIN matters m ON m.id = d.matter_id LEFT JOIN users u ON u.id = d.responsible_id
    WHERE ${where} ORDER BY (d.status IN ('cumplido','cancelado')), coalesce(d.due_date, d.computed_due_date) ASC LIMIT 500`, b.args);
}

export async function listEvents(tx: Tx, f: F & { matter?: string; from?: string; to?: string; category?: string; responsible?: string }) {
  const b = builder();
  b.w.push("e.deleted_at IS NULL", "app_can_see_matter(e.matter_id)");
  if (f.matter) b.add("e.matter_id = ?", f.matter);
  if (f.from) b.add("e.starts_at >= ?", f.from);
  if (f.to) b.add("e.starts_at < ?", f.to);
  if (f.category) b.add("e.category = ?", f.category);
  if (f.responsible) b.add("e.responsible_id = ?", f.responsible);
  return rows<any>(tx, `SELECT e.*, m.code AS matter_code, u.full_name AS responsible_name
    FROM events e LEFT JOIN matters m ON m.id = e.matter_id LEFT JOIN users u ON u.id = e.responsible_id
    WHERE ${b.w.join(" AND ")} ORDER BY e.starts_at ASC LIMIT 1000`, b.args);
}

export async function listTasks(tx: Tx, f: F & { matter?: string; case?: string; responsible?: string; status?: string; priority?: string; open?: string; overdue?: string; q?: string; from?: string; to?: string }) {
  const b = builder();
  b.w.push("t.deleted_at IS NULL", "app_can_see_matter(t.matter_id)");
  if (f.matter) b.add("t.matter_id = ?", f.matter);
  if (f.case) b.add("t.case_id = ?", f.case);
  if (f.responsible) b.add("t.responsible_id = ?", f.responsible);
  if (f.status) b.add("t.status = ?", f.status);
  if (f.priority) b.add("t.priority = ?", f.priority);
  if (f.open) b.w.push("t.status NOT IN ('completada','cancelada')");
  if (f.overdue) b.w.push("t.status NOT IN ('completada','cancelada') AND t.due_date < (now() AT TIME ZONE 'America/Bogota')::date");
  if (f.from) b.add("t.due_date >= ?", f.from);
  if (f.to) b.add("t.due_date <= ?", f.to);
  if (f.q) b.add("(t.title ILIKE '%'||?||'%')", f.q);
  return rows<any>(tx, `SELECT t.*, m.code AS matter_code, k.code AS case_code, u.full_name AS responsible_name
    FROM tasks t LEFT JOIN matters m ON m.id = t.matter_id LEFT JOIN cases k ON k.id = t.case_id LEFT JOIN users u ON u.id = t.responsible_id
    WHERE ${b.w.join(" AND ")}
    ORDER BY (t.status IN ('completada','cancelada')), t.due_date ASC NULLS LAST,
      CASE t.priority WHEN 'critica' THEN 0 WHEN 'alta' THEN 1 WHEN 'media' THEN 2 ELSE 3 END LIMIT 1000`, b.args);
}

export async function listDocuments(tx: Tx, f: F & { matter?: string; client?: string; case?: string; category?: string; tag?: string; q?: string; task?: string }) {
  const b = builder();
  b.w.push("d.deleted_at IS NULL", "app_can_see_matter(d.matter_id)");
  if (f.matter) b.add("d.matter_id = ?", f.matter);
  if (f.client) b.add("d.client_id = ?", f.client);
  if (f.case) b.add("d.case_id = ?", f.case);
  if (f.task) b.add("d.task_id = ?", f.task);
  if (f.category) b.add("d.category = ?", f.category);
  if (f.tag) b.add("? = ANY(d.tags)", f.tag.toLowerCase());
  if (f.q) b.add("(d.title ILIKE '%'||?||'%' OR d.description ILIKE '%'||?||'%' OR v.original_name ILIKE '%'||?||'%' OR array_to_string(d.tags,' ') ILIKE '%'||?||'%')", f.q);
  return rows<any>(tx, `SELECT d.*, v.original_name, v.size_bytes, v.mime_type, m.code AS matter_code, c.full_name AS client_name, u.full_name AS created_by_name
    FROM documents d JOIN document_versions v ON v.document_id = d.id AND v.version = d.current_version
    LEFT JOIN matters m ON m.id = d.matter_id LEFT JOIN clients c ON c.id = d.client_id LEFT JOIN users u ON u.id = d.created_by
    WHERE ${b.w.join(" AND ")} ORDER BY d.created_at DESC LIMIT 500`, b.args);
}

export async function termRules(tx: Tx) {
  return rows<any>(tx, "SELECT * FROM term_rules WHERE is_active ORDER BY name");
}
