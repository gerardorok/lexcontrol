import { requireContext } from "@/lib/context";
import { rows } from "@/lib/db";
import { members, memberOptions, type SP } from "@/server/common";
import { Card, PageHeader, Pagination } from "@/components/ui";
import { FilterBar, FilterDate, FilterSelect } from "@/components/ui/filters";
import { ActivityList } from "@/components/activity";
export const metadata = { title: "Auditoría" };

const TABLES: [string, string][] = [["clients", "Clientes"], ["cases", "Casos"], ["matters", "Expedientes"], ["proceedings", "Actuaciones"], ["deadlines", "Términos"], ["tasks", "Tareas"], ["events", "Agenda"], ["documents", "Documentos"], ["document_versions", "Versiones"], ["fee_agreements", "Honorarios"], ["invoices", "Cuentas de cobro"], ["incomes", "Ingresos"], ["expenses", "Gastos"], ["memberships", "Usuarios"], ["roles", "Roles"], ["term_rules", "Reglas de términos"], ["non_working_days", "Calendario"], ["organizations", "Organización"]];

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireContext("audit.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const { items, total, opts } = await ctx.db(async (tx) => {
    const a: unknown[] = []; const w: string[] = ["true"];
    const add = (sql: string, v: unknown) => { a.push(v); w.push(sql.replace("?", `$${a.length}`)); };
    if (sp.table) add("a.table_name = ?", sp.table);
    if (sp.action) add("a.action = ?", sp.action);
    if (sp.user) add("a.user_id = ?", sp.user);
    if (sp.from) add("a.created_at >= ?::date", sp.from);
    if (sp.to) add("a.created_at < ?::date + 1", sp.to);
    const items = await rows<any>(tx, `SELECT a.*, u.full_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id WHERE ${w.join(" AND ")} ORDER BY a.id DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, a);
    const [{ n }] = await rows<any>(tx, `SELECT count(*)::int n FROM audit_logs a WHERE ${w.join(" AND ")}`, a);
    return { items, total: n, opts: memberOptions(await members(tx)) };
  });
  return (
    <>
      <PageHeader title="Auditoría" subtitle="Registro inalterable de operaciones: la aplicación no puede modificar ni borrar estas entradas." />
      <Card>
        <FilterBar search={false}>
          <FilterSelect name="table" placeholder="Todos los módulos" options={TABLES} />
          <FilterSelect name="action" placeholder="Toda operación" options={[["insert", "Creación"], ["update", "Modificación"], ["delete", "Eliminación"], ["restore", "Restauración"]]} />
          <FilterSelect name="user" placeholder="Todos los usuarios" options={opts} />
          <FilterDate name="from" label="Desde" /><FilterDate name="to" label="Hasta" />
        </FilterBar>
        <ActivityList items={items} />
        <Pagination page={page} pageSize={50} total={total} params={sp} />
      </Card>
    </>
  );
}
