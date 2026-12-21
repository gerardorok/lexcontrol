import "server-only";
import { rows, type Tx } from "@/lib/db";
import { calculateTerm, type CountType, type NonWorkingPeriod, type StartRule, type Unit } from "@/lib/terms/engine";
import { addDays } from "@/lib/terms/dates";

export async function loadNonWorking(tx: Tx, from: string): Promise<NonWorkingPeriod[]> {
  return rows<NonWorkingPeriod>(tx, `SELECT to_char(date_from,'YYYY-MM-DD') AS date_from, to_char(date_to,'YYYY-MM-DD') AS date_to, kind, applies_to, jurisdiction, description
    FROM non_working_days WHERE date_to >= $1 AND date_from <= $2 ORDER BY date_from`, [from, addDays(from, 3 * 366)]);
}

export interface TermCalcParams {
  baseDate: string; duration: number; unit: Unit; countType: CountType; startRule: StartRule; extendIfNonWorking: boolean; jurisdiction?: string | null;
}
export async function computeTerm(tx: Tx, p: TermCalcParams) {
  const nonWorking = await loadNonWorking(tx, p.baseDate);
  const result = calculateTerm({ ...p, nonWorking });
  const years = new Set(nonWorking.filter((n) => n.kind === "festivo").map((n) => n.date_from.slice(0, 4)));
  const needYear = result.dueDate.slice(0, 4);
  if (!years.has(needYear)) result.warnings.push(`No hay festivos registrados para ${needYear}. Cárguelos en Configuración → Calendario antes de confirmar.`);
  return result;
}
