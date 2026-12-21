import { Pool, type PoolClient } from "pg";
import { loadEnv } from "../../scripts/env";
loadEnv();
export const appPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 30 });

export async function tenant<T>(org: string, user: string, fn: (c: PoolClient) => Promise<T>, scopeAll = true): Promise<T> {
  const c = await appPool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT set_config('app.org_id',$1,true), set_config('app.user_id',$2,true), set_config('app.scope_all',$3,true)", [org, user, scopeAll ? "1" : "0"]);
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}

export async function newUserAndOrg(label: string) {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.local`;
  const { rows: [u] } = await appPool.query("INSERT INTO users(email, full_name, password_hash) VALUES ($1,$2,'x') RETURNING id", [email, `Usuario ${label}`]);
  const { rows: [o] } = await appPool.query("SELECT create_organization($1,$2,null,null) AS id", [u.id, `Org ${label}`]);
  return { userId: u.id as string, orgId: o.id as string };
}

export async function newMatter(org: string, user: string) {
  return tenant(org, user, async (c) => {
    const { rows: [cl] } = await c.query(`INSERT INTO clients(organization_id, person_type, full_name, id_type, id_number)
      VALUES ($1,'natural','Cliente Prueba','CC',$2) RETURNING id`, [org, String(Math.floor(Math.random() * 1e9))]);
    const { rows: [cs] } = await c.query(`INSERT INTO cases(organization_id, client_id, title, specialty) VALUES ($1,$2,'Caso','Civil') RETURNING id`, [org, cl.id]);
    const { rows: [st] } = await c.query(`SELECT id FROM matter_statuses ORDER BY sort_order LIMIT 1`);
    return { clientId: cl.id as string, caseId: cs.id as string, statusId: st.id as string };
  });
}
