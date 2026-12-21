import "server-only";
import type { AppContext } from "@/lib/context";
import { rows, type Tx } from "@/lib/db";
import { agreementsWithBalance, expenseList, incomeList, profitability } from "./finance";
import { label, EXPENSE_CATEGORIES, INCOME_KINDS, PRIORITIES, TASK_STATUSES, DEADLINE_STATUSES } from "@/lib/constants";

export type ColType = "text" | "date" | "money" | "number";
export interface Report { title: string; columns: { key: string; label: string; type?: ColType }[]; rows: Record<string, any>[]; totals?: Record<string, number>; note?: string }
export interface ReportFilter { from?: string; to?: string; client?: string; lawyer?: string; specialty?: string; matter?: string; status?: string }

export const REPORT_TYPES = [
  ["expedientes_activos", "Expedientes activos", "legal"], ["expedientes_terminados", "Expedientes terminados", "legal"],
  ["expedientes_especialidad", "Expedientes por especialidad", "legal"], ["expedientes_estado", "Expedientes por estado", "legal"],
  ["audiencias", "Audiencias programadas", "legal"], ["terminos", "Términos próximos a vencer", "legal"],
  ["tareas_pendientes", "Tareas pendientes", "legal"], ["tareas_completadas", "Tareas completadas", "legal"],
  ["ingresos", "Ingresos", "finance"], ["gastos", "Gastos", "finance"], ["cartera", "Cartera (honorarios por cobrar)", "finance"], ["rentabilidad", "Rentabilidad por expediente", "finance"],
] as const;

function mf(f: ReportFilter, a: unknown[], alias = "m") {
  const w: string[] = [`${alias}.deleted_at IS NULL`, `app_can_see_matter(${alias}.id)`];
  const add = (sql: string, v: unknown) => { a.push(v); w.push(sql.replace("?", `$${a.length}`)); };
  if (f.client) add("k.client_id = ?", f.client);
  if (f.lawyer) add(`${alias}.responsible_id = ?`, f.lawyer);
  if (f.specialty) add(`${alias}.specialty = ?`, f.specialty);
  if (f.matter) add(`${alias}.id = ?`, f.matter);
  if (f.status) add(`${alias}.status_id = ?`, f.status);
  if (f.from) add(`${alias}.created_at >= ?::date`, f.from);
  if (f.to) add(`${alias}.created_at < ?::date + 1`, f.to);
  return w.join(" AND ");
}
const matterCols = [
  { key: "code", label: "Código" }, { key: "client", label: "Cliente" }, { key: "case_title", label: "Caso" }, { key: "specialty", label: "Especialidad" },
  { key: "authority", label: "Despacho / autoridad" }, { key: "filing_number", label: "Radicado" }, { key: "status", label: "Estado" },
  { key: "responsible", label: "Responsable" }, { key: "filed_at", label: "Presentación", type: "date" as const }, { key: "amount", label: "Cuantía", type: "money" as const },
];
async function matters(tx: Tx, f: ReportFilter, terminal: boolean | null) {
  const a: unknown[] = [];
  return rows<any>(tx, `SELECT m.code, c.full_name client, k.title case_title, m.specialty, m.authority, m.filing_number, s.name status, u.full_name responsible, m.filed_at, m.amount, m.closed_at
    FROM matters m JOIN cases k ON k.id = m.case_id JOIN clients c ON c.id = k.client_id JOIN matter_statuses s ON s.id = m.status_id LEFT JOIN users u ON u.id = m.responsible_id
    WHERE ${mf(f, a)} ${terminal === null ? "" : terminal ? "AND s.is_terminal" : "AND NOT s.is_terminal"} ORDER BY m.code`, a);
}

export async function buildReport(ctx: AppContext, type: string, f: ReportFilter): Promise<Report> {
  const fin = REPORT_TYPES.find(([k]) => k === type)?.[2] === "finance";
  if (fin && !ctx.can("finance.view")) throw new Error("Sin permiso para informes financieros");
  return ctx.db(async (tx): Promise<Report> => {
    switch (type) {
      case "expedientes_activos": return { title: "Expedientes activos", columns: matterCols, rows: await matters(tx, f, false) };
      case "expedientes_terminados": return { title: "Expedientes terminados", columns: [...matterCols, { key: "closed_at", label: "Terminación", type: "date" }], rows: await matters(tx, f, true) };
      case "expedientes_especialidad":
      case "expedientes_estado": {
        const a: unknown[] = []; const by = type === "expedientes_estado" ? "s.name" : "m.specialty";
        const r = await rows<any>(tx, `SELECT ${by} grupo, count(*) FILTER (WHERE NOT s.is_terminal)::int activos, count(*) FILTER (WHERE s.is_terminal)::int terminados, count(*)::int total
          FROM matters m JOIN cases k ON k.id = m.case_id JOIN matter_statuses s ON s.id = m.status_id WHERE ${mf(f, a)} GROUP BY 1 ORDER BY total DESC`, a);
        return { title: type === "expedientes_estado" ? "Expedientes por estado" : "Expedientes por especialidad",
          columns: [{ key: "grupo", label: type === "expedientes_estado" ? "Estado" : "Especialidad" }, { key: "activos", label: "Activos", type: "number" }, { key: "terminados", label: "Terminados", type: "number" }, { key: "total", label: "Total", type: "number" }],
          rows: r, totals: { activos: r.reduce((s, x) => s + x.activos, 0), terminados: r.reduce((s, x) => s + x.terminados, 0), total: r.reduce((s, x) => s + x.total, 0) } };
      }
      case "audiencias": {
        const a: unknown[] = [f.from ?? new Date().toISOString().slice(0, 10)];
        let w = "e.deleted_at IS NULL AND e.category = 'audiencia' AND e.status = 'programado' AND e.starts_at >= $1::date AND app_can_see_matter(e.matter_id)";
        if (f.to) { a.push(f.to); w += ` AND e.starts_at < $${a.length}::date + 1`; }
        if (f.lawyer) { a.push(f.lawyer); w += ` AND e.responsible_id = $${a.length}`; }
        if (f.matter) { a.push(f.matter); w += ` AND e.matter_id = $${a.length}`; }
        if (f.client) { a.push(f.client); w += ` AND k.client_id = $${a.length}`; }
        const r = await rows<any>(tx, `SELECT to_char(e.starts_at AT TIME ZONE 'America/Bogota','YYYY-MM-DD HH24:MI') fecha, e.title, m.code, c.full_name client, e.location, e.virtual_link, u.full_name responsible
          FROM events e LEFT JOIN matters m ON m.id = e.matter_id LEFT JOIN cases k ON k.id = m.case_id LEFT JOIN clients c ON c.id = k.client_id LEFT JOIN users u ON u.id = e.responsible_id
          WHERE ${w} ORDER BY e.starts_at`, a);
        return { title: "Audiencias programadas", columns: [{ key: "fecha", label: "Fecha y hora" }, { key: "title", label: "Audiencia" }, { key: "code", label: "Expediente" }, { key: "client", label: "Cliente" }, { key: "location", label: "Ubicación" }, { key: "virtual_link", label: "Enlace" }, { key: "responsible", label: "Responsable" }], rows: r };
      }
      case "terminos": {
        const a: unknown[] = []; let w = "d.deleted_at IS NULL AND d.status IN ('por_confirmar','confirmado') AND app_can_see_matter(d.matter_id)";
        if (f.from) { a.push(f.from); w += ` AND coalesce(d.due_date,d.computed_due_date) >= $${a.length}`; }
        if (f.to) { a.push(f.to); w += ` AND coalesce(d.due_date,d.computed_due_date) <= $${a.length}`; }
        if (f.lawyer) { a.push(f.lawyer); w += ` AND d.responsible_id = $${a.length}`; }
        if (f.matter) { a.push(f.matter); w += ` AND d.matter_id = $${a.length}`; }
        if (f.client) { a.push(f.client); w += ` AND k.client_id = $${a.length}`; }
        const r = await rows<any>(tx, `SELECT coalesce(d.due_date,d.computed_due_date) vence, (coalesce(d.due_date,d.computed_due_date) - (now() AT TIME ZONE 'America/Bogota')::date) dias, d.title, m.code, c.full_name client, d.legal_basis, d.status, u.full_name responsible
          FROM deadlines d JOIN matters m ON m.id = d.matter_id JOIN cases k ON k.id = m.case_id JOIN clients c ON c.id = k.client_id LEFT JOIN users u ON u.id = d.responsible_id WHERE ${w} ORDER BY vence`, a);
        return { title: "Términos abiertos", note: "Los términos 'Por confirmar' muestran la fecha sugerida por el sistema, pendiente de verificación humana.",
          columns: [{ key: "vence", label: "Vencimiento", type: "date" }, { key: "dias", label: "Días restantes", type: "number" }, { key: "title", label: "Término" }, { key: "code", label: "Expediente" }, { key: "client", label: "Cliente" }, { key: "legal_basis", label: "Fundamento" }, { key: "status_l", label: "Estado" }, { key: "responsible", label: "Responsable" }],
          rows: r.map((x) => ({ ...x, status_l: label(DEADLINE_STATUSES, x.status) })) };
      }
      case "tareas_pendientes":
      case "tareas_completadas": {
        const done = type === "tareas_completadas";
        const a: unknown[] = []; let w = `t.deleted_at IS NULL AND app_can_see_matter(t.matter_id) AND ${done ? "t.status = 'completada'" : "t.status NOT IN ('completada','cancelada')"}`;
        const dcol = done ? "(t.completed_at AT TIME ZONE 'America/Bogota')::date" : "t.due_date";
        if (f.from) { a.push(f.from); w += ` AND ${dcol} >= $${a.length}`; }
        if (f.to) { a.push(f.to); w += ` AND ${dcol} <= $${a.length}`; }
        if (f.lawyer) { a.push(f.lawyer); w += ` AND t.responsible_id = $${a.length}`; }
        if (f.matter) { a.push(f.matter); w += ` AND t.matter_id = $${a.length}`; }
        if (f.client) { a.push(f.client); w += ` AND k.client_id = $${a.length}`; }
        const r = await rows<any>(tx, `SELECT t.code, t.title, m.code matter, u.full_name responsible, t.due_date, t.priority, t.status, (t.completed_at AT TIME ZONE 'America/Bogota')::date completed
          FROM tasks t LEFT JOIN matters m ON m.id = t.matter_id LEFT JOIN cases k ON k.id = t.case_id LEFT JOIN users u ON u.id = t.responsible_id WHERE ${w} ORDER BY t.due_date NULLS LAST`, a);
        return { title: done ? "Tareas completadas" : "Tareas pendientes",
          columns: [{ key: "code", label: "Código" }, { key: "title", label: "Tarea" }, { key: "matter", label: "Expediente" }, { key: "responsible", label: "Responsable" }, { key: "due_date", label: "Fecha límite", type: "date" }, { key: "priority_l", label: "Prioridad" }, done ? { key: "completed", label: "Completada", type: "date" } : { key: "status_l", label: "Estado" }],
          rows: r.map((x) => ({ ...x, priority_l: label(PRIORITIES, x.priority), status_l: label(TASK_STATUSES, x.status) })) };
      }
      case "ingresos": {
        const r = (await incomeList(tx, { from: f.from, to: f.to, client: f.client, lawyer: f.lawyer, matter: f.matter })).filter((x) => x.status === "recibido");
        return { title: "Ingresos recibidos", columns: [{ key: "received_on", label: "Fecha", type: "date" }, { key: "concept", label: "Concepto" }, { key: "client_name", label: "Cliente" }, { key: "matter_code", label: "Expediente" }, { key: "kind_l", label: "Tipo" }, { key: "amount", label: "Valor", type: "money" }],
          rows: r.map((x) => ({ ...x, kind_l: label(INCOME_KINDS, x.kind) })), totals: { amount: r.reduce((s, x) => s + x.amount, 0) } };
      }
      case "gastos": {
        const r = (await expenseList(tx, { from: f.from, to: f.to, client: f.client, lawyer: f.lawyer, matter: f.matter })).filter((x) => x.status !== "anulado");
        return { title: "Gastos", columns: [{ key: "spent_on", label: "Fecha", type: "date" }, { key: "concept", label: "Concepto" }, { key: "cat_l", label: "Categoría" }, { key: "matter_code", label: "Expediente" }, { key: "responsible_name", label: "Responsable" }, { key: "status", label: "Estado" }, { key: "amount", label: "Valor", type: "money" }],
          rows: r.map((x) => ({ ...x, cat_l: label(EXPENSE_CATEGORIES, x.category) })), totals: { amount: r.reduce((s, x) => s + x.amount, 0) } };
      }
      case "cartera": {
        const today = new Date().toISOString().slice(0, 10);
        const r = (await agreementsWithBalance(tx, { client: f.client, lawyer: f.lawyer, matter: f.matter })).filter((a) => a.status === "vigente").map((a) => {
          const late = (a.installments ?? []).filter((q: any) => q.paid < q.amount && q.due_date < today);
          return { client_name: a.client_name, matter_code: a.matter_code, description: a.description, agreed: a.agreed_amount, invoiced: a.invoiced, paid: a.paid, pending: a.agreed_amount - a.paid, overdue: late.reduce((s: number, q: any) => s + q.amount - q.paid, 0) };
        });
        const sum = (k: string) => r.reduce((s, x: any) => s + x[k], 0);
        return { title: "Cartera de honorarios", note: "Saldo pendiente = honorarios pactados − honorarios recaudados.", columns: [{ key: "client_name", label: "Cliente" }, { key: "matter_code", label: "Expediente" }, { key: "description", label: "Acuerdo" }, { key: "agreed", label: "Pactado", type: "money" }, { key: "invoiced", label: "Facturado", type: "money" }, { key: "paid", label: "Recaudado", type: "money" }, { key: "pending", label: "Saldo", type: "money" }, { key: "overdue", label: "Vencido", type: "money" }],
          rows: r, totals: { agreed: sum("agreed"), invoiced: sum("invoiced"), paid: sum("paid"), pending: sum("pending"), overdue: sum("overdue") } };
      }
      case "rentabilidad": {
        const r = await profitability(tx, "matter", { from: f.from, to: f.to, client: f.client, lawyer: f.lawyer, matter: f.matter }, 1000);
        const sum = (k: string) => r.reduce((s, x: any) => s + Number(x[k]), 0);
        return { title: "Rentabilidad por expediente", note: "Resultado neto de caja = ingresos efectivamente recaudados − gastos efectivamente pagados.", columns: [{ key: "label", label: "Expediente" }, { key: "agreed", label: "Pactado", type: "money" }, { key: "collected", label: "Honorarios recaudados", type: "money" }, { key: "income", label: "Ingresos totales", type: "money" }, { key: "expenses", label: "Gastos pagados", type: "money" }, { key: "net", label: "Resultado neto", type: "money" }, { key: "pending", label: "Saldo por cobrar", type: "money" }],
          rows: r, totals: { agreed: sum("agreed"), collected: sum("collected"), income: sum("income"), expenses: sum("expenses"), net: sum("net"), pending: sum("pending") } };
      }
    }
    throw new Error("Tipo de informe no válido");
  });
}
