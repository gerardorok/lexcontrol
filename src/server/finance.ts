import "server-only";
import type { AppContext } from "@/lib/context";
import { one, rows, type Tx } from "@/lib/db";

export interface FinFilter { from?: string | null; to?: string | null; client?: string | null; matter?: string | null; lawyer?: string | null; case?: string | null }

/** Ingresos que cuentan como honorarios recaudados (excluye reembolsos y otros). */
export const FEE_KINDS = "('anticipo','pago_parcial','pago_total','honorario_resultado')";

/** Fragmento WHERE común: alcance por expediente + filtros opcionales. */
function scope(alias: string, dateCol: string | null, f: FinFilter, args: unknown[]) {
  const add = (v: unknown) => { args.push(v); return `$${args.length}`; };
  const w = [`${alias}.deleted_at IS NULL`, `app_can_see_matter(${alias}.matter_id)`];
  if (dateCol && f.from) w.push(`${alias}.${dateCol} >= ${add(f.from)}`);
  if (dateCol && f.to) w.push(`${alias}.${dateCol} <= ${add(f.to)}`);
  if (f.client) w.push(`${alias}.client_id = ${add(f.client)}`);
  if (f.matter) w.push(`${alias}.matter_id = ${add(f.matter)}`);
  if (f.case) w.push(`${alias}.case_id = ${add(f.case)}`);
  if (f.lawyer) w.push(`${alias}.matter_id IN (SELECT id FROM matters WHERE responsible_id = ${add(f.lawyer)})`);
  return w.join(" AND ");
}

export async function financeSummary(tx: Tx, f: FinFilter) {
  const a1: unknown[] = [], a2: unknown[] = [], a3: unknown[] = [], a4: unknown[] = [], a5: unknown[] = [], a6: unknown[] = [];
  const agreed = await one<any>(tx, `SELECT coalesce(sum(agreed_amount),0) v, count(*)::int n FROM fee_agreements f WHERE ${scope("f", "agreed_on", f, a1)} AND f.status <> 'anulado'`, a1);
  const invoiced = await one<any>(tx, `SELECT coalesce(sum(amount),0) v FROM invoices i WHERE ${scope("i", "issued_on", { ...f }, a2).replace("i.deleted_at IS NULL", "i.status = 'emitida'")}`, a2);
  const inc = await one<any>(tx, `SELECT coalesce(sum(amount) FILTER (WHERE kind IN ${FEE_KINDS}),0) fees, coalesce(sum(amount),0) total,
      coalesce(sum(amount) FILTER (WHERE kind = 'reembolso_gasto'),0) reimb FROM incomes i WHERE ${scope("i", "received_on", f, a3)} AND i.status = 'recibido'`, a3);
  const exp = await one<any>(tx, `SELECT coalesce(sum(amount) FILTER (WHERE status='pagado'),0) paid, coalesce(sum(amount) FILTER (WHERE status='pendiente'),0) pending,
      coalesce(sum(amount) FILTER (WHERE status='pagado' AND reimbursable),0) reimbursable FROM expenses e WHERE ${scope("e", "spent_on", f, a4)}`, a4);
  // Cartera vencida: cuotas y cuentas de cobro vencidas con saldo.
  const overdueInst = await one<any>(tx, `SELECT coalesce(sum(greatest(q.amount - coalesce(p.paid,0),0)),0) v, count(*) FILTER (WHERE q.amount > coalesce(p.paid,0))::int n
      FROM fee_installments q JOIN fee_agreements f ON f.id = q.agreement_id
      LEFT JOIN (SELECT installment_id, sum(amount) paid FROM incomes WHERE deleted_at IS NULL AND status='recibido' GROUP BY 1) p ON p.installment_id = q.id
      WHERE q.deleted_at IS NULL AND f.status = 'vigente' AND q.due_date < (now() AT TIME ZONE 'America/Bogota')::date AND ${scope("f", null, f, a5)}`, a5);
  const overdueInv = await one<any>(tx, `SELECT coalesce(sum(greatest(i.amount - coalesce(p.paid,0),0)),0) v, count(*) FILTER (WHERE i.amount > coalesce(p.paid,0))::int n
      FROM invoices i LEFT JOIN (SELECT invoice_id, sum(amount) paid FROM incomes WHERE deleted_at IS NULL AND status='recibido' GROUP BY 1) p ON p.invoice_id = i.id
      WHERE i.status = 'emitida' AND NOT EXISTS (SELECT 1 FROM fee_installments q WHERE q.agreement_id = i.agreement_id AND q.deleted_at IS NULL) AND i.due_on < (now() AT TIME ZONE 'America/Bogota')::date AND ${scope("i", null, f, a6).replace("i.deleted_at IS NULL", "true")}`, a6);
  const collected = inc!.fees as number;
  return {
    agreed: agreed!.v as number, agreementsCount: agreed!.n as number,
    invoiced: invoiced!.v as number,
    collected, incomeTotal: inc!.total as number, reimbursed: inc!.reimb as number,
    expensesPaid: exp!.paid as number, expensesPending: exp!.pending as number, reimbursableExpenses: exp!.reimbursable as number,
    /** Resultado neto de caja = ingresos efectivamente recaudados − gastos efectivamente pagados */
    netCash: (inc!.total as number) - (exp!.paid as number),
    /** Saldo pendiente de cobro = honorarios pactados − honorarios recaudados */
    pending: (agreed!.v as number) - collected,
    overdue: (overdueInst!.v as number) + (overdueInv!.v as number), overdueCount: (overdueInst!.n as number) + (overdueInv!.n as number),
  };
}

export async function monthlySeries(tx: Tx, f: FinFilter, months = 12) {
  const a1: unknown[] = [], a2: unknown[] = [];
  const inc = await rows<any>(tx, `SELECT to_char(date_trunc('month', received_on),'YYYY-MM') m, sum(amount) v FROM incomes i
    WHERE ${scope("i", null, f, a1)} AND i.status='recibido' AND received_on >= date_trunc('month', now()) - interval '${months - 1} months' GROUP BY 1`, a1);
  const exp = await rows<any>(tx, `SELECT to_char(date_trunc('month', spent_on),'YYYY-MM') m, sum(amount) v FROM expenses e
    WHERE ${scope("e", null, f, a2)} AND e.status='pagado' AND spent_on >= date_trunc('month', now()) - interval '${months - 1} months' GROUP BY 1`, a2);
  const out: { month: string; label: string; ingresos: number; gastos: number; neto: number }[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const ingresos = inc.find((r) => r.m === key)?.v ?? 0;
    const gastos = exp.find((r) => r.m === key)?.v ?? 0;
    out.push({ month: key, label: new Intl.DateTimeFormat("es-CO", { month: "short", year: "2-digit", timeZone: "UTC" }).format(d), ingresos, gastos, neto: ingresos - gastos });
  }
  return out;
}

/** Rentabilidad agrupada por expediente, cliente o abogado. */
export async function profitability(tx: Tx, by: "matter" | "client" | "lawyer", f: FinFilter, limit = 50) {
  const a: unknown[] = [];
  const wi = scope("i", "received_on", f, a);
  const we = scope("e", "spent_on", f, a);
  const wf = scope("f", "agreed_on", f, a);
  const key = { matter: "matter_id", client: "client_id", lawyer: "lawyer_id" }[by];
  const label = {
    matter: "(SELECT m.code || ' · ' || k.title FROM matters m JOIN cases k ON k.id = m.case_id WHERE m.id = x.key)",
    client: "(SELECT full_name FROM clients WHERE id = x.key)",
    lawyer: "(SELECT full_name FROM users WHERE id = x.key)",
  }[by];
  const lawyerExpr = (alias: string) => `(SELECT responsible_id FROM matters WHERE id = ${alias}.matter_id)`;
  const sel = (alias: string) => (by === "lawyer" ? lawyerExpr(alias) : by === "client" && alias === "e" ? `coalesce(e.client_id, (SELECT k.client_id FROM matters m JOIN cases k ON k.id=m.case_id WHERE m.id = e.matter_id))` : `${alias}.${key}`);
  return rows<any>(tx, `WITH x AS (
      SELECT ${sel("i")} AS key, sum(amount) FILTER (WHERE kind IN ${FEE_KINDS}) fees, sum(amount) inc, 0::numeric exp, 0::numeric agreed FROM incomes i WHERE ${wi} AND i.status='recibido' GROUP BY 1
      UNION ALL SELECT ${sel("e")}, 0, 0, sum(amount), 0 FROM expenses e WHERE ${we} AND e.status='pagado' GROUP BY 1
      UNION ALL SELECT ${sel("f")}, 0, 0, 0, sum(agreed_amount) FROM fee_agreements f WHERE ${wf} AND f.status <> 'anulado' GROUP BY 1)
    SELECT x.key, ${label} AS label, coalesce(sum(agreed),0) agreed, coalesce(sum(fees),0) collected, coalesce(sum(inc),0) income, coalesce(sum(exp),0) expenses,
           coalesce(sum(inc),0) - coalesce(sum(exp),0) net, coalesce(sum(agreed),0) - coalesce(sum(fees),0) pending
      FROM x WHERE x.key IS NOT NULL GROUP BY x.key ORDER BY net DESC LIMIT ${limit}`, a);
}

export async function agreementsWithBalance(tx: Tx, f: FinFilter) {
  const a: unknown[] = [];
  return rows<any>(tx, `SELECT f.*, c.full_name AS client_name, m.code AS matter_code,
      coalesce((SELECT sum(amount) FROM incomes i WHERE i.agreement_id = f.id AND i.deleted_at IS NULL AND i.status='recibido' AND i.kind IN ${FEE_KINDS}),0) AS paid,
      coalesce((SELECT sum(amount) FROM invoices v WHERE v.agreement_id = f.id AND v.status='emitida'),0) AS invoiced,
      (SELECT json_agg(json_build_object('id', q.id, 'number', q.number, 'due_date', q.due_date, 'amount', q.amount,
          'paid', coalesce((SELECT sum(amount) FROM incomes i WHERE i.installment_id = q.id AND i.deleted_at IS NULL AND i.status='recibido'),0)) ORDER BY q.number)
         FROM fee_installments q WHERE q.agreement_id = f.id AND q.deleted_at IS NULL) AS installments
    FROM fee_agreements f JOIN clients c ON c.id = f.client_id LEFT JOIN matters m ON m.id = f.matter_id
    WHERE ${scope("f", null, f, a)} ORDER BY f.agreed_on DESC LIMIT 300`, a);
}

export async function incomeList(tx: Tx, f: FinFilter & { kind?: string | null; q?: string | null }) {
  const a: unknown[] = [];
  let w = scope("i", "received_on", f, a);
  if (f.kind) { a.push(f.kind); w += ` AND i.kind = $${a.length}`; }
  if (f.q) { a.push(f.q); w += ` AND i.concept ILIKE '%'||$${a.length}||'%'`; }
  return rows<any>(tx, `SELECT i.*, c.full_name AS client_name, m.code AS matter_code, inv.code AS invoice_code, q.number AS installment_number
    FROM incomes i JOIN clients c ON c.id = i.client_id LEFT JOIN matters m ON m.id = i.matter_id LEFT JOIN invoices inv ON inv.id = i.invoice_id
    LEFT JOIN fee_installments q ON q.id = i.installment_id WHERE ${w} ORDER BY i.received_on DESC, i.created_at DESC LIMIT 500`, a);
}

export async function expenseList(tx: Tx, f: FinFilter & { category?: string | null; status?: string | null; q?: string | null }) {
  const a: unknown[] = [];
  let w = scope("e", "spent_on", f, a);
  if (f.category) { a.push(f.category); w += ` AND e.category = $${a.length}`; }
  if (f.status) { a.push(f.status); w += ` AND e.status = $${a.length}`; }
  if (f.q) { a.push(f.q); w += ` AND e.concept ILIKE '%'||$${a.length}||'%'`; }
  return rows<any>(tx, `SELECT e.*, c.full_name AS client_name, m.code AS matter_code, u.full_name AS responsible_name
    FROM expenses e LEFT JOIN clients c ON c.id = e.client_id LEFT JOIN matters m ON m.id = e.matter_id LEFT JOIN users u ON u.id = e.responsible_id
    WHERE ${w} ORDER BY e.spent_on DESC, e.created_at DESC LIMIT 500`, a);
}

export async function invoiceList(tx: Tx, f: FinFilter) {
  const a: unknown[] = [];
  const w = scope("i", "issued_on", f, a).replace("i.deleted_at IS NULL", "true");
  return rows<any>(tx, `SELECT i.*, c.full_name AS client_name, m.code AS matter_code,
      coalesce((SELECT sum(amount) FROM incomes x WHERE x.invoice_id = i.id AND x.deleted_at IS NULL AND x.status='recibido'),0) AS paid
    FROM invoices i JOIN clients c ON c.id = i.client_id LEFT JOIN matters m ON m.id = i.matter_id WHERE ${w} ORDER BY i.issued_on DESC LIMIT 300`, a);
}

export async function financeForMatter(ctx: AppContext, matterId: string) {
  return ctx.db(async (tx) => ({
    summary: await financeSummary(tx, { matter: matterId }),
    agreements: await agreementsWithBalance(tx, { matter: matterId }),
    incomes: await incomeList(tx, { matter: matterId }),
    expenses: await expenseList(tx, { matter: matterId }),
    invoices: await invoiceList(tx, { matter: matterId }),
  }));
}
