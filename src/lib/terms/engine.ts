import { addDays, addMonths, isValidISO, isWeekend, type ISODate } from "./dates";

export type CountType = "habiles" | "calendario" | "judiciales";
export type Unit = "dias" | "meses" | "anios";
export type StartRule = "dia_siguiente" | "mismo_dia";

export interface NonWorkingPeriod {
  date_from: ISODate;
  date_to: ISODate;
  kind: "festivo" | "vacancia_judicial" | "suspension_terminos" | "cierre_despacho" | "otro";
  applies_to: "todos" | "judicial";
  jurisdiction?: string | null;
  description: string;
}

export interface TermInput {
  /** Fecha desde la cual corre el término (normalmente la notificación). */
  baseDate: ISODate;
  duration: number;
  unit: Unit;
  countType: CountType;
  startRule: StartRule;
  extendIfNonWorking: boolean;
  jurisdiction?: string | null;
  nonWorking: NonWorkingPeriod[];
}

export interface SkippedDay { date: ISODate; reason: string }
export interface TermResult {
  dueDate: ISODate;
  firstCountedDay: ISODate | null;
  countedDays: number;
  skipped: SkippedDay[];
  extendedFrom: ISODate | null;
  warnings: string[];
  explanation: string[];
}

export const COUNT_LABEL: Record<CountType, string> = {
  habiles: "días hábiles",
  calendario: "días calendario",
  judiciales: "días judiciales",
};
export const UNIT_LABEL: Record<Unit, string> = { dias: "días", meses: "meses", anios: "años" };

const MAX_ITER = 5000;

function matchesJurisdiction(p: NonWorkingPeriod, j?: string | null) {
  return !p.jurisdiction || !j || p.jurisdiction.toLowerCase() === j.toLowerCase();
}

/**
 * Evalúa si un día NO se cuenta según el tipo de conteo.
 * - calendario: solo se excluyen suspensiones de términos.
 * - habiles: fines de semana, festivos y cierres que aplican a "todos".
 * - judiciales: además, vacancia judicial y cierres del despacho.
 * Devuelve la razón de exclusión, o null si el día cuenta.
 * `notes` recoge periodos atravesados que podrían afectar el cómputo.
 */
export function exclusionReason(d: ISODate, ct: CountType, input: Pick<TermInput, "nonWorking" | "jurisdiction">, notes?: Set<string>): string | null {
  for (const p of input.nonWorking) {
    if (d < p.date_from || d > p.date_to || !matchesJurisdiction(p, input.jurisdiction)) continue;
    if (p.kind === "suspension_terminos") return `Suspensión de términos: ${p.description}`;
    if (ct === "calendario") continue;
    if (p.applies_to === "todos") return p.description;
    if (ct === "judiciales") return p.description;
    notes?.add(`El término atraviesa "${p.description}" (${p.date_from} a ${p.date_to}), que no se descuenta en días hábiles. Verifique si debe contarse como días judiciales.`);
  }
  if (ct !== "calendario" && isWeekend(d)) return "Fin de semana";
  return null;
}

export function calculateTerm(input: TermInput): TermResult {
  if (!isValidISO(input.baseDate)) throw new Error("Fecha base inválida");
  if (!Number.isInteger(input.duration) || input.duration <= 0) throw new Error("Duración inválida");

  const skipped: SkippedDay[] = [];
  const notes = new Set<string>();
  const explanation: string[] = [];
  const warnings: string[] = [
    "Cálculo sugerido: verifique la norma aplicable, la forma de notificación y las circunstancias del despacho antes de confirmar.",
  ];
  let due: ISODate;
  let firstCounted: ISODate | null = null;
  let counted = 0;
  let extendedFrom: ISODate | null = null;

  if (input.unit === "dias") {
    let d = input.startRule === "dia_siguiente" ? addDays(input.baseDate, 1) : input.baseDate;
    explanation.push(
      `Término de ${input.duration} ${COUNT_LABEL[input.countType]} contado ${input.startRule === "dia_siguiente" ? "desde el día siguiente a" : "desde el mismo día de"} ${input.baseDate}.`,
    );
    let i = 0;
    for (;;) {
      if (++i > MAX_ITER) throw new Error("No fue posible calcular el término (demasiados días no hábiles).");
      const reason = exclusionReason(d, input.countType, input, notes);
      if (reason) skipped.push({ date: d, reason });
      else {
        counted++;
        if (!firstCounted) firstCounted = d;
        if (counted === input.duration) break;
      }
      d = addDays(d, 1);
    }
    due = d;
  } else {
    const months = input.unit === "meses" ? input.duration : input.duration * 12;
    due = addMonths(input.baseDate, months);
    explanation.push(
      `Término de ${input.duration} ${UNIT_LABEL[input.unit]} contado según el calendario desde ${input.baseDate}: vence el día equivalente (${due}).`,
    );
    warnings.push("En términos de meses o años verifique si la norma aplicable dispone una regla distinta de cómputo.");
    // Suspensiones de términos dentro del periodo: se advierten, no se ajustan automáticamente.
    for (const p of input.nonWorking) {
      if (p.kind === "suspension_terminos" && p.date_to >= input.baseDate && p.date_from <= due && matchesJurisdiction(p, input.jurisdiction)) {
        notes.add(`Hubo suspensión de términos (${p.description}, ${p.date_from} a ${p.date_to}) dentro del periodo: ajuste manualmente si corresponde.`);
      }
    }
  }

  // Si vence en día no hábil, se extiende al siguiente hábil.
  if (input.extendIfNonWorking) {
    const ct: CountType = input.countType === "judiciales" ? "judiciales" : "habiles";
    let i = 0;
    let reason = exclusionReason(due, ct, input);
    if (reason) extendedFrom = due;
    while (reason) {
      if (++i > MAX_ITER) throw new Error("No fue posible extender el vencimiento.");
      skipped.push({ date: due, reason: `${reason} (vencimiento trasladado)` });
      due = addDays(due, 1);
      reason = exclusionReason(due, ct, input);
    }
    if (extendedFrom) explanation.push(`El vencimiento caía en día no hábil (${extendedFrom}); se traslada al ${due}.`);
  }

  if (input.unit === "dias") {
    explanation.push(`Se contaron ${counted} días; se excluyeron ${skipped.length} días no computables.`);
  }
  warnings.push(...notes);
  return { dueDate: due, firstCountedDay: firstCounted, countedDays: counted, skipped, extendedFrom, warnings, explanation };
}

/** Semáforo de vencimiento con umbrales configurables. */
export type Light = "verde" | "amarillo" | "rojo" | "gris";
export function trafficLight(daysLeft: number | null, warningDays: number, criticalDays: number): Light {
  if (daysLeft === null) return "gris";
  if (daysLeft <= criticalDays) return "rojo";
  if (daysLeft <= warningDays) return "amarillo";
  return "verde";
}
