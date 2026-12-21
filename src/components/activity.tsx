import { dateTime } from "@/lib/format";
import { Badge, EmptyState } from "@/components/ui";

const TABLES: Record<string, string> = {
  clients: "Cliente", cases: "Caso", matters: "Expediente", proceedings: "Actuación", deadlines: "Término", tasks: "Tarea",
  events: "Evento", documents: "Documento", document_versions: "Versión de documento", fee_agreements: "Honorarios pactados",
  fee_installments: "Cuota", invoices: "Cuenta de cobro", incomes: "Ingreso", expenses: "Gasto", memberships: "Membresía",
  roles: "Rol", matter_statuses: "Estado procesal", term_rules: "Regla de términos", non_working_days: "Día no hábil",
  organizations: "Organización", matter_assignees: "Asignación de expediente",
};
const ACTIONS: Record<string, [string, string]> = {
  insert: ["Creación", "green"], update: ["Modificación", "blue"], delete: ["Eliminación", "red"], restore: ["Restauración", "amber"], hard_delete: ["Borrado", "red"],
};
const HIDDEN = new Set(["updated_at", "created_at", "organization_id", "id"]);

export function ActivityList({ items }: { items: any[] }) {
  if (!items.length) return <EmptyState title="Sin actividad registrada" />;
  return (
    <ol className="divide-y divide-slate-100">
      {items.map((a) => {
        const [lbl, tone] = ACTIONS[a.action] ?? [a.action, "slate"];
        const name = a.new_data?.code ?? a.new_data?.title ?? a.new_data?.full_name ?? a.new_data?.name ?? a.old_data?.title ?? "";
        const fields = (a.changed_fields ?? []).filter((f: string) => !HIDDEN.has(f));
        return (
          <li key={a.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-start sm:gap-4">
            <span className="w-40 shrink-0 text-xs text-slate-500">{dateTime(a.created_at)}</span>
            <div className="min-w-0 flex-1 text-sm">
              <Badge tone={tone}>{lbl}</Badge> <span className="font-medium text-slate-800">{TABLES[a.table_name] ?? a.table_name}</span>
              {name && <span className="text-slate-600"> · {String(name)}</span>}
              {a.action === "update" && fields.length > 0 && (
                <div className="mt-1 space-y-0.5 text-xs text-slate-500">
                  {fields.slice(0, 6).map((f: string) => (
                    <div key={f} className="truncate"><span className="font-medium">{f}</span>: {fmt(a.old_data?.[f])} → {fmt(a.new_data?.[f])}</div>
                  ))}
                </div>
              )}
            </div>
            <span className="text-xs text-slate-500">{a.full_name ?? "Sistema"}</span>
          </li>
        );
      })}
    </ol>
  );
}
function fmt(v: unknown) {
  if (v === null || v === undefined || v === "") return "∅";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 60 ? s.slice(0, 60) + "…" : s;
}
