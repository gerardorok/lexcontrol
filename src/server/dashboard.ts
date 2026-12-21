import "server-only";
import type { AppContext } from "@/lib/context";
import { one, rows } from "@/lib/db";
import { financeSummary, monthlySeries } from "./finance";

export async function dashboardData(ctx: AppContext) {
  const s = ctx.org.settings;
  return ctx.db(async (tx) => {
    const k = await one<any>(tx, `SELECT
      (SELECT count(*) FROM clients WHERE deleted_at IS NULL)::int clients,
      (SELECT count(*) FROM cases c WHERE deleted_at IS NULL AND status <> 'cerrado' AND app_can_see_case(c.id))::int cases_active,
      (SELECT count(*) FROM matters m JOIN matter_statuses st ON st.id = m.status_id WHERE m.deleted_at IS NULL AND NOT st.is_terminal AND app_can_see_matter(m.id))::int matters_active,
      (SELECT count(*) FROM matters m JOIN matter_statuses st ON st.id = m.status_id WHERE m.deleted_at IS NULL AND st.is_terminal AND app_can_see_matter(m.id))::int matters_closed,
      (SELECT count(*) FROM events e WHERE deleted_at IS NULL AND category='audiencia' AND status='programado' AND starts_at >= now() AND starts_at < now() + interval '30 days' AND app_can_see_matter(e.matter_id))::int hearings,
      (SELECT count(*) FROM deadlines d WHERE deleted_at IS NULL AND status IN ('por_confirmar','confirmado') AND app_can_see_matter(d.matter_id)
         AND coalesce(due_date, computed_due_date) BETWEEN (now() AT TIME ZONE 'America/Bogota')::date AND (now() AT TIME ZONE 'America/Bogota')::date + $1::int)::int terms_soon,
      (SELECT count(*) FROM deadlines d WHERE deleted_at IS NULL AND status IN ('por_confirmar','confirmado') AND app_can_see_matter(d.matter_id)
         AND coalesce(due_date, computed_due_date) < (now() AT TIME ZONE 'America/Bogota')::date)::int terms_overdue,
      (SELECT count(*) FROM deadlines d WHERE deleted_at IS NULL AND status = 'por_confirmar' AND app_can_see_matter(d.matter_id))::int terms_unconfirmed,
      (SELECT count(*) FROM tasks t WHERE deleted_at IS NULL AND status NOT IN ('completada','cancelada') AND app_can_see_matter(t.matter_id))::int tasks_open,
      (SELECT count(*) FROM tasks t WHERE deleted_at IS NULL AND status = 'completada' AND app_can_see_matter(t.matter_id))::int tasks_done`, [s.term_warning_days]);
    const byStatus = await rows<any>(tx, `SELECT st.id, st.name label, count(m.id)::int value FROM matter_statuses st
      LEFT JOIN matters m ON m.status_id = st.id AND m.deleted_at IS NULL AND app_can_see_matter(m.id)
      WHERE st.is_active OR m.id IS NOT NULL GROUP BY st.id, st.name, st.sort_order HAVING count(m.id) > 0 ORDER BY st.sort_order`);
    const bySpecialty = await rows<any>(tx, `SELECT specialty label, count(*)::int value FROM cases c WHERE deleted_at IS NULL AND app_can_see_case(c.id) GROUP BY 1 ORDER BY 2 DESC LIMIT 10`);
    // Productividad: tareas con fecha límite completadas en los últimos 90 días, a tiempo vs tarde, por responsable.
    const productivity = await rows<any>(tx, `SELECT u.full_name label,
        count(*) FILTER (WHERE t.status='completada')::int done,
        count(*) FILTER (WHERE t.status='completada' AND t.due_date IS NOT NULL AND (t.completed_at AT TIME ZONE 'America/Bogota')::date <= t.due_date)::int on_time,
        count(*) FILTER (WHERE t.status NOT IN ('completada','cancelada') AND t.due_date < (now() AT TIME ZONE 'America/Bogota')::date)::int overdue,
        count(*) FILTER (WHERE t.status NOT IN ('completada','cancelada'))::int open
      FROM tasks t JOIN users u ON u.id = t.responsible_id
      WHERE t.deleted_at IS NULL AND app_can_see_matter(t.matter_id) AND (t.status <> 'completada' OR t.completed_at > now() - interval '90 days')
      GROUP BY u.full_name ORDER BY done DESC LIMIT 10`);
    const finance = ctx.can("finance.view") ? { summary: await financeSummary(tx, {}), series: await monthlySeries(tx, {}, 12) } : null;
    return { k: k!, byStatus, bySpecialty, productivity, finance };
  });
}
