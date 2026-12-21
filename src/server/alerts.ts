import "server-only";
import type { AppContext } from "@/lib/context";
import { rows } from "@/lib/db";
import { trafficLight, type Light } from "@/lib/terms/engine";

export interface Alert {
  kind: "termino" | "termino_por_confirmar" | "tarea" | "audiencia";
  title: string;
  detail: string;
  href: string;
  light: Light;
  date: string;
  daysLeft: number | null;
}

/** Alertas prioritarias calculadas en tiempo real según umbrales configurables. */
export async function priorityAlerts(ctx: AppContext, limit = 30): Promise<Alert[]> {
  const s = ctx.org.settings;
  const offsets = (s.term_alert_offsets ?? [10, 5, 3, 1, 0, -1]).map(Number);
  const horizon = Math.max(...offsets.filter((n) => n >= 0), 0);
  const includeOverdue = offsets.some((n) => n < 0);
  return ctx.db(async (tx) => {
    const terms = await rows<any>(tx, `
      SELECT d.id, d.title, d.status, coalesce(d.due_date, d.computed_due_date) AS eff, m.id AS matter_id, m.code,
             (coalesce(d.due_date, d.computed_due_date) - (now() AT TIME ZONE 'America/Bogota')::date) AS days_left
        FROM deadlines d JOIN matters m ON m.id = d.matter_id
       WHERE d.deleted_at IS NULL AND m.deleted_at IS NULL AND d.status IN ('por_confirmar','confirmado')
         AND app_can_see_matter(m.id)
         AND (d.status = 'por_confirmar'
              OR (coalesce(d.due_date, d.computed_due_date) - (now() AT TIME ZONE 'America/Bogota')::date) <= $1)
         AND ($2 OR coalesce(d.due_date, d.computed_due_date) >= (now() AT TIME ZONE 'America/Bogota')::date)
       ORDER BY eff ASC LIMIT 100`, [horizon, includeOverdue]);
    const tasks = await rows<any>(tx, `
      SELECT t.id, t.code, t.title, t.due_date, (t.due_date - (now() AT TIME ZONE 'America/Bogota')::date) AS days_left
        FROM tasks t
       WHERE t.deleted_at IS NULL AND t.status NOT IN ('completada','cancelada') AND t.due_date IS NOT NULL
         AND t.responsible_id = $1 AND t.due_date <= (now() AT TIME ZONE 'America/Bogota')::date + 1
         AND app_can_see_matter(t.matter_id)
       ORDER BY t.due_date LIMIT 50`, [ctx.user.id]);
    const hearings = await rows<any>(tx, `
      SELECT e.id, e.title, e.starts_at, m.code,
             ((e.starts_at AT TIME ZONE 'America/Bogota')::date - (now() AT TIME ZONE 'America/Bogota')::date) AS days_left
        FROM events e LEFT JOIN matters m ON m.id = e.matter_id
       WHERE e.deleted_at IS NULL AND e.category = 'audiencia' AND e.status = 'programado'
         AND e.starts_at >= now() AND e.starts_at < now() + interval '7 days'
         AND app_can_see_matter(e.matter_id)
       ORDER BY e.starts_at LIMIT 30`);
    const out: Alert[] = [];
    for (const t of terms) {
      const unconfirmed = t.status === "por_confirmar";
      out.push({
        kind: unconfirmed ? "termino_por_confirmar" : "termino",
        title: unconfirmed ? `Término por confirmar: ${t.title}` : t.title,
        detail: `${t.code} · ${t.days_left < 0 ? `vencido hace ${-t.days_left} día(s)` : t.days_left === 0 ? "vence hoy" : `vence en ${t.days_left} día(s)`}${unconfirmed ? " (fecha sugerida)" : ""}`,
        href: `/expedientes/${t.matter_id}?tab=agenda`,
        light: trafficLight(t.days_left, s.term_warning_days, s.term_critical_days),
        date: t.eff,
        daysLeft: t.days_left,
      });
    }
    for (const t of tasks) out.push({
      kind: "tarea", title: `Tarea ${t.days_left < 0 ? "vencida" : "por vencer"}: ${t.title}`, detail: `${t.code} · límite ${t.due_date}`,
      href: `/tareas/${t.id}`, light: t.days_left < 0 ? "rojo" : "amarillo", date: t.due_date, daysLeft: t.days_left,
    });
    for (const h of hearings) out.push({
      kind: "audiencia", title: `Audiencia: ${h.title}`, detail: `${h.code ?? "General"} · ${new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(h.starts_at)}`,
      href: `/agenda/${h.id}`, light: h.days_left <= 1 ? "rojo" : h.days_left <= 3 ? "amarillo" : "verde", date: h.starts_at.toISOString().slice(0, 10), daysLeft: h.days_left,
    });
    const rank = { rojo: 0, amarillo: 1, verde: 2, gris: 3 };
    return out.sort((a, b) => rank[a.light] - rank[b.light] || a.date.localeCompare(b.date)).slice(0, limit);
  });
}
