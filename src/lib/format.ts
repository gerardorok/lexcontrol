const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("es-CO");

export const money = (v: number | null | undefined) => (v === null || v === undefined ? "—" : cop.format(v));
export const number = (v: number | null | undefined) => (v === null || v === undefined ? "—" : num.format(v));

/** 'YYYY-MM-DD' → '21 dic 2026' */
export function date(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) {
  if (!d) return "—";
  const x = typeof d === "string" && d.length === 10 ? new Date(`${d}T12:00:00Z`) : new Date(d);
  return new Intl.DateTimeFormat("es-CO", { ...opts, timeZone: typeof d === "string" && d.length === 10 ? "UTC" : "America/Bogota" }).format(x);
}
export function dateTime(d: string | Date | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(new Date(d));
}
export function time(d: string | Date | null | undefined) {
  if (!d) return "";
  return new Intl.DateTimeFormat("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota" }).format(new Date(d));
}
/** Fecha/hora local de Bogotá para inputs: { date: 'YYYY-MM-DD', time: 'HH:mm' } */
export function bogotaParts(d: Date | string) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(d));
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}
/** Colombia no tiene horario de verano: UTC-5 fijo. */
export function bogotaToUTC(dateStr: string, timeStr = "00:00"): Date {
  return new Date(`${dateStr}T${timeStr}:00-05:00`);
}
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
