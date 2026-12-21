import { addDays, dayOfWeek, toISO, type ISODate } from "./dates";

/** Domingo de Pascua (algoritmo gregoriano anónimo). */
export function easterSunday(year: number): ISODate {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toISO(new Date(Date.UTC(year, month - 1, day)));
}

/** Traslada al lunes siguiente si no cae en lunes (Ley 51 de 1983). */
function nextMonday(d: ISODate): ISODate {
  const w = dayOfWeek(d);
  return w === 1 ? d : addDays(d, (8 - w) % 7);
}

export interface Holiday { date: ISODate; name: string }

/**
 * Festivos nacionales de Colombia (Ley 51 de 1983 y fechas fijas).
 * El despacho puede editar el calendario resultante en Configuración.
 */
export function colombianHolidays(year: number): Holiday[] {
  const p = (m: number, d: number) => `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const easter = easterSunday(year);
  const list: Holiday[] = [
    { date: p(1, 1), name: "Año Nuevo" },
    { date: nextMonday(p(1, 6)), name: "Día de los Reyes Magos" },
    { date: nextMonday(p(3, 19)), name: "Día de San José" },
    { date: addDays(easter, -3), name: "Jueves Santo" },
    { date: addDays(easter, -2), name: "Viernes Santo" },
    { date: p(5, 1), name: "Día del Trabajo" },
    { date: addDays(easter, 43), name: "Ascensión del Señor" },
    { date: addDays(easter, 64), name: "Corpus Christi" },
    { date: addDays(easter, 71), name: "Sagrado Corazón de Jesús" },
    { date: nextMonday(p(6, 29)), name: "San Pedro y San Pablo" },
    { date: p(7, 20), name: "Día de la Independencia" },
    { date: p(8, 7), name: "Batalla de Boyacá" },
    { date: nextMonday(p(8, 15)), name: "Asunción de la Virgen" },
    { date: nextMonday(p(10, 12)), name: "Día de la Raza" },
    { date: nextMonday(p(11, 1)), name: "Todos los Santos" },
    { date: nextMonday(p(11, 11)), name: "Independencia de Cartagena" },
    { date: p(12, 8), name: "Inmaculada Concepción" },
    { date: p(12, 25), name: "Navidad" },
  ];
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

/** Periodos de vacancia judicial colectiva sugeridos (Ley 270 de 1996, art. 146). */
export function judicialVacancy(year: number): { from: ISODate; to: ISODate; name: string }[] {
  const easter = easterSunday(year);
  return [
    { from: addDays(easter, -6), to: addDays(easter, -4), name: "Vacancia judicial de Semana Santa (lunes a miércoles)" },
    { from: `${year}-12-20`, to: `${year + 1}-01-10`, name: "Vacancia judicial colectiva de fin de año" },
  ];
}
