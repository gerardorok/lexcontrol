import "server-only";
import type { Tx } from "@/lib/db";
import { colombianHolidays, judicialVacancy } from "@/lib/terms/holidays-co";

/** Carga festivos nacionales y vacancia judicial sugerida para un año. */
export async function seedCalendarYear(tx: Tx, orgId: string, userId: string, year: number) {
  for (const h of colombianHolidays(year)) {
    await tx.query(
      `INSERT INTO non_working_days(organization_id, date_from, date_to, kind, applies_to, description, source, created_by)
       VALUES ($1,$2,$2,'festivo','todos',$3,'Ley 51 de 1983 / calendario nacional',$4) ON CONFLICT DO NOTHING`,
      [orgId, h.date, h.name, userId],
    );
  }
  for (const v of judicialVacancy(year)) {
    await tx.query(
      `INSERT INTO non_working_days(organization_id, date_from, date_to, kind, applies_to, description, source, created_by)
       VALUES ($1,$2,$3,'vacancia_judicial','judicial',$4,'Ley 270 de 1996, art. 146 — verifique acuerdos del CSJ y despachos que no cierran',$5)
       ON CONFLICT DO NOTHING`,
      [orgId, v.from, v.to, v.name, userId],
    );
  }
}

/**
 * Plantillas de reglas de términos de referencia. Quedan marcadas como
 * "requiere revisión": el despacho debe verificarlas antes de usarlas.
 */
const RULE_TEMPLATES: [string, string, string, number, "dias" | "meses", "habiles" | "calendario" | "judiciales", string][] = [
  ["Recurso de reposición (CGP)", "Ordinaria", "Código General del Proceso", 3, "dias", "judiciales", "CGP, art. 318 (cómputo: art. 118)"],
  ["Recurso de apelación de autos fuera de audiencia (CGP)", "Ordinaria", "Código General del Proceso", 3, "dias", "judiciales", "CGP, art. 322 num. 1 (cómputo: art. 118)"],
  ["Traslado de la demanda — proceso verbal (CGP)", "Ordinaria", "Código General del Proceso", 20, "dias", "judiciales", "CGP, art. 369 (cómputo: art. 118)"],
  ["Traslado de la demanda — proceso verbal sumario (CGP)", "Ordinaria", "Código General del Proceso", 10, "dias", "judiciales", "CGP, art. 391 (cómputo: art. 118)"],
  ["Impugnación del fallo de tutela", "Constitucional", "Acción de tutela", 3, "dias", "habiles", "Decreto 2591 de 1991, art. 31"],
  ["Notificación personal por mensaje de datos", null as any, "Ley 2213 de 2022", 2, "dias", "habiles", "Ley 2213 de 2022, art. 8 (se entiende surtida tras dos días hábiles del envío)"],
  ["Recurso de reposición / apelación en vía administrativa", "Administrativa (no judicial)", "CPACA", 10, "dias", "habiles", "Ley 1437 de 2011 (CPACA), art. 76"],
  ["Caducidad — nulidad y restablecimiento del derecho", "Contencioso administrativa", "CPACA", 4, "meses", "calendario", "Ley 1437 de 2011 (CPACA), art. 164 num. 2 lit. d"],
];

export async function seedTermRules(tx: Tx, orgId: string, userId: string) {
  for (const [name, jur, proc, dur, unit, ct, basis] of RULE_TEMPLATES) {
    await tx.query(
      `INSERT INTO term_rules(organization_id, name, jurisdiction, procedure, duration, unit, count_type, start_rule, legal_basis, notes, requires_review, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'dia_siguiente',$8,$9,true,$10) ON CONFLICT DO NOTHING`,
      [orgId, name, jur, proc, dur, unit, ct, basis,
       "Plantilla de referencia. Verifique vigencia, forma de notificación y aplicabilidad al caso concreto antes de usarla.", userId],
    );
  }
}

export async function bootstrapOrganization(tx: Tx, orgId: string, userId: string) {
  const y = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric" }).format(new Date()));
  for (let year = y - 1; year <= y + 2; year++) await seedCalendarYear(tx, orgId, userId, year);
  await seedTermRules(tx, orgId, userId);
}
