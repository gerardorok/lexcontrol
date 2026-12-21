import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError, type ZodType } from "zod";
import { ForbiddenError } from "@/lib/context";
import { formObject } from "@/lib/validation";

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  data?: Record<string, unknown>;
}
export const initialResult: ActionResult = { ok: false };

export class UserError extends Error {}

export function parseForm<T>(schema: ZodType<T>, fd: FormData): T {
  return schema.parse(formObject(fd));
}

/** Ejecuta la lógica de una acción y traduce errores a mensajes comprensibles. */
export async function run(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e: any) {
    unstable_rethrow(e); // deja pasar redirect()/notFound()
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const i of e.issues) {
        const k = String(i.path[0] ?? "_");
        fieldErrors[k] ??= i.message;
      }
      return { ok: false, error: "Revise los campos marcados.", fieldErrors };
    }
    if (e instanceof ForbiddenError || e instanceof UserError) return { ok: false, error: e.message };
    switch (e?.code) {
      case "23505":
        return { ok: false, error: "Ya existe un registro con esos datos (valor duplicado)." };
      case "23503":
        return { ok: false, error: "Una de las referencias seleccionadas no es válida o no pertenece a su organización." };
      case "23514":
        return { ok: false, error: e.message?.includes("inmutable") ? e.message : "Los datos no cumplen las reglas de integridad (revise fechas y valores)." };
      case "42501":
        return { ok: false, error: "Operación no permitida." };
    }
    console.error("[action error]", e);
    return { ok: false, error: "Ocurrió un error inesperado. Intente nuevamente." };
  }
}
