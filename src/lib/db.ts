import "server-only";
import { Pool, types, type PoolClient } from "pg";

// Tipos: fechas jurídicas como 'YYYY-MM-DD' (sin zona horaria), numéricos como number.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

const g = globalThis as unknown as { __lxPool?: Pool };
export const pool =
  g.__lxPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DB_POOL_MAX ?? 10),
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
  });
if (process.env.NODE_ENV !== "production") g.__lxPool = pool;

export type Tx = PoolClient;

/** Contexto de tenant que se fija en cada transacción. */
export interface TenantCtx {
  orgId: string;
  userId: string;
  scopeAll: boolean; // puede ver todos los expedientes
  ip?: string | null;
}

/** Consulta sin tenant: solo para tablas globales (usuarios, sesiones). */
export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const r = await pool.query(sql, params);
  return r.rows as T[];
}

/**
 * Ejecuta fn dentro de una transacción con el contexto de la organización.
 * Las políticas RLS de PostgreSQL usan app.org_id para impedir cualquier
 * acceso a filas de otra organización.
 */
export async function withTenant<T>(ctx: TenantCtx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `SELECT set_config('app.org_id', $1, true), set_config('app.user_id', $2, true),
              set_config('app.scope_all', $3, true), set_config('app.ip', $4, true)`,
      [ctx.orgId, ctx.userId, ctx.scopeAll ? "1" : "0", ctx.ip ?? ""],
    );
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function rows<T = Record<string, any>>(tx: Tx, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await tx.query(sql, params)).rows as T[];
}
export async function one<T = Record<string, any>>(tx: Tx, sql: string, params: unknown[] = []): Promise<T | null> {
  return ((await tx.query(sql, params)).rows[0] as T) ?? null;
}
