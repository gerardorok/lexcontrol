"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { actionContext } from "@/lib/context";
import { parseForm, run, UserError, type ActionResult } from "@/lib/actions";
import { email, enumOf, optStr, reqStr } from "@/lib/validation";
import { CLIENT_STATUSES, ID_TYPES } from "@/lib/constants";
import { softDelete } from "@/server/common";

const schema = z.object({
  person_type: enumOf([["natural", ""], ["juridica", ""]] as const, "el tipo de persona"),
  full_name: reqStr("El nombre o razón social", 250),
  id_type: enumOf(ID_TYPES, "el tipo de identificación"),
  id_number: z.preprocess((v) => String(v ?? "").replace(/[\s.]/g, ""), z.string().min(3, "Número de identificación no válido.").max(30)),
  address: optStr(250), city: optStr(100), department: optStr(100), phone: optStr(50), email: email(),
  legal_rep_name: optStr(200), legal_rep_id: optStr(40), notes: optStr(), status: enumOf(CLIENT_STATUSES, "el estado"),
}).superRefine((d, c) => {
  if (d.person_type === "juridica" && !d.legal_rep_name) c.addIssue({ code: "custom", path: ["legal_rep_name"], message: "Indique el representante legal de la persona jurídica." });
});

const cols = ["person_type", "full_name", "id_type", "id_number", "address", "city", "department", "phone", "email", "legal_rep_name", "legal_rep_id", "notes", "status"] as const;

export async function createClientAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("clients.manage");
    const d = parseForm(schema, fd);
    const id = await ctx.db(async (tx) => (await tx.query(
      `INSERT INTO clients(organization_id, ${cols.join(",")}, created_by) VALUES ($1, ${cols.map((_, i) => `$${i + 2}`).join(",")}, $${cols.length + 2}) RETURNING id`,
      [ctx.org.id, ...cols.map((c) => d[c]), ctx.user.id])).rows[0].id);
    if (fd.get("_redirect") === "1") redirect(`/clientes/${id}`);
    return { ok: true, data: { id } };
  });
}

export async function updateClientAction(id: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("clients.manage");
    const d = parseForm(schema, fd);
    await ctx.db((tx) => tx.query(`UPDATE clients SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")} WHERE id = $1 AND deleted_at IS NULL`, [id, ...cols.map((c) => d[c])]));
    return { ok: true };
  });
}

export async function deleteClientAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const ctx = await actionContext("clients.manage");
    const id = String(fd.get("id"));
    await softDelete(ctx, "clients", id, async (tx) => {
      const { rows } = await tx.query("SELECT count(*)::int n FROM cases WHERE client_id = $1 AND deleted_at IS NULL", [id]);
      if (rows[0].n > 0) throw new UserError("No se puede eliminar un cliente con casos activos. Elimine o cierre primero sus casos.");
    });
    redirect("/clientes");
  });
}
