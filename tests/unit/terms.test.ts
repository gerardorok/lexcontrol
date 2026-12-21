import { describe, expect, it } from "vitest";
import { colombianHolidays, easterSunday } from "@/lib/terms/holidays-co";
import { calculateTerm, trafficLight, type NonWorkingPeriod } from "@/lib/terms/engine";
import { addMonths } from "@/lib/terms/dates";

const holidays = (y: number): NonWorkingPeriod[] =>
  colombianHolidays(y).map((h) => ({ date_from: h.date, date_to: h.date, kind: "festivo", applies_to: "todos", description: h.name }));

describe("Festivos de Colombia", () => {
  it("calcula la Pascua", () => {
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
  });
  it("coincide con el calendario oficial 2026", () => {
    expect(colombianHolidays(2026).map((h) => h.date)).toEqual([
      "2026-01-01", "2026-01-12", "2026-03-23", "2026-04-02", "2026-04-03", "2026-05-01", "2026-05-18",
      "2026-06-08", "2026-06-15", "2026-06-29", "2026-07-20", "2026-08-07", "2026-08-17", "2026-10-12",
      "2026-11-02", "2026-11-16", "2026-12-08", "2026-12-25",
    ]);
  });
});

describe("Motor de términos", () => {
  const base = { startRule: "dia_siguiente" as const, extendIfNonWorking: true, nonWorking: holidays(2026) };

  it("3 días hábiles saltando fin de semana", () => {
    // Notificado viernes 2026-03-06 → lunes 9, martes 10, miércoles 11
    const r = calculateTerm({ ...base, baseDate: "2026-03-06", duration: 3, unit: "dias", countType: "habiles" });
    expect(r.dueDate).toBe("2026-03-11");
    expect(r.firstCountedDay).toBe("2026-03-09");
  });

  it("excluye festivos (San José 2026-03-23)", () => {
    const r = calculateTerm({ ...base, baseDate: "2026-03-20", duration: 2, unit: "dias", countType: "habiles" });
    expect(r.dueDate).toBe("2026-03-25");
    expect(r.skipped.some((s) => s.date === "2026-03-23")).toBe(true);
  });

  it("días calendario vencen en día inhábil y se trasladan", () => {
    // 2026-03-04 + 10 días calendario = sábado 14 → lunes 16
    const r = calculateTerm({ ...base, baseDate: "2026-03-04", duration: 10, unit: "dias", countType: "calendario" });
    expect(r.extendedFrom).toBe("2026-03-14");
    expect(r.dueDate).toBe("2026-03-16");
  });

  it("sin traslado cuando la regla no lo permite", () => {
    const r = calculateTerm({ ...base, extendIfNonWorking: false, baseDate: "2026-03-04", duration: 10, unit: "dias", countType: "calendario" });
    expect(r.dueDate).toBe("2026-03-14");
  });

  it("días judiciales descuentan vacancia; días hábiles solo advierten", () => {
    const vac: NonWorkingPeriod = { date_from: "2026-12-20", date_to: "2027-01-10", kind: "vacancia_judicial", applies_to: "judicial", description: "Vacancia" };
    const nw = [...holidays(2026), ...holidays(2027), vac];
    const j = calculateTerm({ ...base, nonWorking: nw, baseDate: "2026-12-17", duration: 3, unit: "dias", countType: "judiciales" });
    // 18 (vie) cuenta; 21 dic–10 ene vacancia; 11 ene festivo (Reyes trasladado); 12 y 13 cuentan
    expect(j.dueDate).toBe("2027-01-13");
    const h = calculateTerm({ ...base, nonWorking: nw, baseDate: "2026-12-17", duration: 3, unit: "dias", countType: "habiles" });
    expect(h.dueDate).toBe("2026-12-22");
    expect(h.warnings.some((w) => w.includes("Vacancia"))).toBe(true);
  });

  it("suspensión de términos detiene incluso días calendario", () => {
    const sus: NonWorkingPeriod = { date_from: "2026-03-10", date_to: "2026-03-12", kind: "suspension_terminos", applies_to: "todos", description: "Acuerdo CSJ" };
    const r = calculateTerm({ ...base, nonWorking: [sus], baseDate: "2026-03-08", duration: 5, unit: "dias", countType: "calendario" });
    // 9, (10-12 suspendidos), 13, 14, 15, 16 → 16 (lunes)
    expect(r.dueDate).toBe("2026-03-16");
  });

  it("meses según calendario y fin de mes", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    const r = calculateTerm({ ...base, baseDate: "2026-01-15", duration: 4, unit: "meses", countType: "calendario" });
    expect(r.dueDate).toBe("2026-05-15");
  });

  it("rechaza datos inválidos", () => {
    expect(() => calculateTerm({ ...base, baseDate: "2026-02-30", duration: 3, unit: "dias", countType: "habiles" })).toThrow();
    expect(() => calculateTerm({ ...base, baseDate: "2026-02-03", duration: 0, unit: "dias", countType: "habiles" })).toThrow();
  });

  it("siempre exige verificación humana", () => {
    const r = calculateTerm({ ...base, baseDate: "2026-03-06", duration: 3, unit: "dias", countType: "habiles" });
    expect(r.warnings[0]).toMatch(/verifique/i);
  });

  it("semáforo configurable", () => {
    expect(trafficLight(10, 5, 2)).toBe("verde");
    expect(trafficLight(4, 5, 2)).toBe("amarillo");
    expect(trafficLight(2, 5, 2)).toBe("rojo");
    expect(trafficLight(-1, 5, 2)).toBe("rojo");
  });
});
