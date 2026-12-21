import { z } from "zod";
import { isValidISO } from "@/lib/terms/dates";

const empty = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : typeof v === "string" ? v.trim() : v);

export const reqStr = (label: string, max = 250) =>
  z.preprocess(empty, z.string({ error: `${label} es obligatorio.` }).min(1, `${label} es obligatorio.`).max(max, `${label} es demasiado largo.`));
export const optStr = (max = 5000) => z.preprocess(empty, z.string().max(max, "Texto demasiado largo.").optional().nullable()).transform((v) => v ?? null);
export const reqDate = (label: string) =>
  z.preprocess(empty, z.string({ error: `${label} es obligatoria.` }).refine(isValidISO, `${label} no es válida.`));
export const optDate = () => z.preprocess(empty, z.string().refine(isValidISO, "Fecha no válida.").optional().nullable()).transform((v) => v ?? null);
export const optUuid = () => z.preprocess(empty, z.uuid("Selección no válida.").optional().nullable()).transform((v) => v ?? null);
export const reqUuid = (label: string) => z.preprocess(empty, z.uuid(`Seleccione ${label}.`));
export const enumOf = <T extends readonly (readonly [string, string])[]>(list: T, label: string) =>
  z.preprocess(empty, z.enum(list.map(([k]) => k) as [string, ...string[]], { error: `Seleccione ${label}.` }));
const parseMoney = (v: unknown) => {
  const s = empty(v);
  if (s === undefined || s === null) return undefined;
  // Admite "1.500.000", "1500000", "1.500.000,50"
  const clean = String(s).replace(/[$\s]/g, "").replace(/\./g, "").replace(",", ".");
  return Number(clean);
};
export const reqMoney = (label: string) =>
  z.preprocess(parseMoney, z.number({ error: `${label} es obligatorio.` }).finite(`${label} no es válido.`).positive(`${label} debe ser mayor que cero.`).max(1e15));
export const optMoney = () => z.preprocess(parseMoney, z.number().finite("Valor no válido.").min(0, "No puede ser negativo.").max(1e15).optional().nullable()).transform((v) => v ?? null);
export const reqInt = (label: string, min = 1, max = 3650) =>
  z.preprocess((v) => (empty(v) === undefined ? undefined : Number(v)), z.number({ error: `${label} es obligatorio.` }).int(`${label} debe ser entero.`).min(min).max(max));
export const bool = () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());
export const email = () => z.preprocess(empty, z.email("Correo electrónico no válido.").max(200).optional().nullable()).transform((v) => v ?? null);

export function formObject(fd: FormData): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (k in o) o[k] = ([] as unknown[]).concat(o[k], v);
    else o[k] = v;
  }
  return o;
}
