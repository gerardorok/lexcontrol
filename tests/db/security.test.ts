import { afterAll, describe, expect, it } from "vitest";
import { appPool, newMatter, newUserAndOrg, tenant } from "./helpers";

afterAll(() => appPool.end());

describe("Aislamiento multi-tenant (RLS)", () => {
  it("una organización no ve ni modifica datos de otra", async () => {
    const a = await newUserAndOrg("a");
    const b = await newUserAndOrg("b");
    const ma = await newMatter(a.orgId, a.userId);
    const seen = await tenant(b.orgId, b.userId, (c) => c.query("SELECT id FROM clients WHERE id = $1", [ma.clientId]));
    expect(seen.rowCount).toBe(0);
    const upd = await tenant(b.orgId, b.userId, (c) => c.query("UPDATE clients SET notes='x' WHERE id = $1", [ma.clientId]));
    expect(upd.rowCount).toBe(0);
    // Insertar con organization_id ajeno es rechazado por la política
    await expect(tenant(b.orgId, b.userId, (c) =>
      c.query(`INSERT INTO clients(organization_id, person_type, full_name, id_type, id_number) VALUES ($1,'natural','Intruso','CC','123456')`, [a.orgId]),
    )).rejects.toThrow(/row-level security/);
    // Sin contexto de organización no se ve nada
    const none = await appPool.query("SELECT count(*)::int n FROM clients");
    expect(none.rows[0].n).toBe(0);
  });

  it("no se puede vincular un caso de otra organización (FK compuesta)", async () => {
    const a = await newUserAndOrg("fa");
    const b = await newUserAndOrg("fb");
    const ma = await newMatter(a.orgId, a.userId);
    const mb = await newMatter(b.orgId, b.userId);
    await expect(tenant(b.orgId, b.userId, (c) =>
      c.query(`INSERT INTO matters(organization_id, case_id, matter_type, specialty, status_id) VALUES ($1,$2,'judicial','Civil',$3)`, [b.orgId, ma.caseId, mb.statusId]),
    )).rejects.toThrow(/foreign key/);
  });
});

describe("Consecutivo de expedientes", () => {
  it("genera EXP-AAAA-NNN sin duplicados bajo 40 inserciones concurrentes", async () => {
    const a = await newUserAndOrg("conc");
    const m = await newMatter(a.orgId, a.userId);
    const year = new Date().toLocaleString("en-CA", { timeZone: "America/Bogota", year: "numeric" });
    const codes = await Promise.all(Array.from({ length: 40 }, () =>
      tenant(a.orgId, a.userId, async (c) => {
        const { rows: [r] } = await c.query(
          `INSERT INTO matters(organization_id, case_id, matter_type, specialty, status_id, code) VALUES ($1,$2,'judicial','Civil',$3,'EXP-MANUAL-999') RETURNING code`,
          [a.orgId, m.caseId, m.statusId]);
        return r.code as string;
      })));
    expect(new Set(codes).size).toBe(40);
    expect(codes).toContain(`EXP-${year}-001`);
    expect(codes).toContain(`EXP-${year}-040`);
    expect(codes.every((c) => /^EXP-\d{4}-\d{3,}$/.test(c))).toBe(true);
  });

  it("cada organización tiene su propio consecutivo", async () => {
    const a = await newUserAndOrg("sa"); const b = await newUserAndOrg("sb");
    const ma = await newMatter(a.orgId, a.userId); const mb = await newMatter(b.orgId, b.userId);
    const ins = (o: any, m: any) => tenant(o.orgId, o.userId, async (c) => (await c.query(
      `INSERT INTO matters(organization_id, case_id, matter_type, specialty, status_id) VALUES ($1,$2,'judicial','Civil',$3) RETURNING code`, [o.orgId, m.caseId, m.statusId])).rows[0].code);
    expect((await ins(a, ma)).endsWith("-001")).toBe(true);
    expect((await ins(b, mb)).endsWith("-001")).toBe(true);
  });

  it("el código es inmutable", async () => {
    const a = await newUserAndOrg("imm");
    const m = await newMatter(a.orgId, a.userId);
    const id = await tenant(a.orgId, a.userId, async (c) => (await c.query(
      `INSERT INTO matters(organization_id, case_id, matter_type, specialty, status_id) VALUES ($1,$2,'judicial','Civil',$3) RETURNING id`, [a.orgId, m.caseId, m.statusId])).rows[0].id);
    await expect(tenant(a.orgId, a.userId, (c) => c.query("UPDATE matters SET code='EXP-2000-001' WHERE id=$1", [id]))).rejects.toThrow(/inmutable/);
  });
});

describe("Integridad y auditoría", () => {
  it("la aplicación no puede borrar físicamente registros jurídicos ni auditoría", async () => {
    const a = await newUserAndOrg("del");
    const m = await newMatter(a.orgId, a.userId);
    await expect(tenant(a.orgId, a.userId, (c) => c.query("DELETE FROM clients WHERE id=$1", [m.clientId]))).rejects.toThrow(/permission denied/);
    await expect(tenant(a.orgId, a.userId, (c) => c.query("DELETE FROM audit_logs"))).rejects.toThrow(/permission denied/);
    await expect(tenant(a.orgId, a.userId, (c) => c.query("UPDATE audit_logs SET action='x'"))).rejects.toThrow(/permission denied/);
  });

  it("registra auditoría con usuario y campos modificados", async () => {
    const a = await newUserAndOrg("aud");
    const m = await newMatter(a.orgId, a.userId);
    await tenant(a.orgId, a.userId, (c) => c.query("UPDATE clients SET deleted_at = now(), deleted_by=$2 WHERE id=$1", [m.clientId, a.userId]));
    const logs = await tenant(a.orgId, a.userId, (c) => c.query("SELECT action, user_id, changed_fields FROM audit_logs WHERE record_id=$1 ORDER BY id", [m.clientId]));
    expect(logs.rows.map((r) => r.action)).toEqual(["insert", "delete"]);
    expect(logs.rows[1].user_id).toBe(a.userId);
    expect(logs.rows[1].changed_fields).toContain("deleted_at");
  });

  it("el historial de estados conserva el nombre aunque se renombre el estado", async () => {
    const a = await newUserAndOrg("hist");
    const m = await newMatter(a.orgId, a.userId);
    await tenant(a.orgId, a.userId, async (c) => {
      const { rows: [mt] } = await c.query(`INSERT INTO matters(organization_id, case_id, matter_type, specialty, status_id) VALUES ($1,$2,'judicial','Civil',$3) RETURNING id`, [a.orgId, m.caseId, m.statusId]);
      await c.query("UPDATE matter_statuses SET name='Renombrado' WHERE id=$1", [m.statusId]);
      const { rows } = await c.query("SELECT to_status_name FROM matter_status_history WHERE matter_id=$1", [mt.id]);
      expect(rows[0].to_status_name).toBe("Por iniciar");
    });
  });

  it("un término confirmado exige fecha y responsable de la confirmación", async () => {
    const a = await newUserAndOrg("dl");
    const m = await newMatter(a.orgId, a.userId);
    await expect(tenant(a.orgId, a.userId, async (c) => {
      const { rows: [mt] } = await c.query(`INSERT INTO matters(organization_id, case_id, matter_type, specialty, status_id) VALUES ($1,$2,'judicial','Civil',$3) RETURNING id`, [a.orgId, m.caseId, m.statusId]);
      await c.query(`INSERT INTO deadlines(organization_id, matter_id, title, start_date, duration, unit, count_type, status) VALUES ($1,$2,'T','2026-01-01',3,'dias','habiles','confirmado')`, [a.orgId, mt.id]);
    })).rejects.toThrow(/check constraint/);
  });
});
