/** Utilidades de fechas civiles ('YYYY-MM-DD') sin zona horaria. */
export type ISODate = string;

export function parseISO(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}
export function toISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: ISODate, n: number): ISODate {
  const x = parseISO(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toISO(x);
}
export function dayOfWeek(d: ISODate): number {
  return parseISO(d).getUTCDay(); // 0 = domingo
}
export function isWeekend(d: ISODate): boolean {
  const w = dayOfWeek(d);
  return w === 0 || w === 6;
}
/** Suma meses respetando el calendario: si el día no existe, último día del mes. */
export function addMonths(d: ISODate, n: number): ISODate {
  const x = parseISO(d);
  const day = x.getUTCDate();
  const target = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return toISO(target);
}
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400_000);
}
/** Fecha de hoy en Colombia. */
export function todayBogota(): ISODate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}
export function isValidISO(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && toISO(parseISO(d)) === d;
}
