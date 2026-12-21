import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { query } from "@/lib/db";

export const SESSION_COOKIE = "lx_session";
const SESSION_DAYS = Number(process.env.SESSION_DAYS ?? 7);
const IDLE_HOURS = Number(process.env.SESSION_IDLE_HOURS ?? 12);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() ?? h.get("x-real-ip") ?? null;
}

export async function createSession(userId: string, orgId: string | null) {
  const token = randomBytes(32).toString("base64url");
  const h = await headers();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await query(
    `INSERT INTO sessions(user_id, token_hash, organization_id, ip, user_agent, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [userId, sha256(token), orgId, await clientIp(), h.get("user-agent")?.slice(0, 300) ?? null, expires],
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export interface SessionUser {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  orgId: string | null;
  mustChangePassword: boolean;
}

/** Sesión vigente (cacheada por petición). */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const [s] = await query<any>(
    `SELECT s.id, s.organization_id, s.last_seen_at, u.id AS user_id, u.email, u.full_name, u.must_change_password
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()
        AND s.last_seen_at > now() - make_interval(hours => $2) AND u.is_active`,
    [sha256(token), IDLE_HOURS],
  );
  if (!s) return null;
  if (Date.now() - new Date(s.last_seen_at).getTime() > 5 * 60_000) {
    await query("UPDATE sessions SET last_seen_at = now() WHERE id = $1", [s.id]);
  }
  return {
    sessionId: s.id,
    userId: s.user_id,
    email: s.email,
    fullName: s.full_name,
    orgId: s.organization_id,
    mustChangePassword: s.must_change_password,
  };
});

export async function requireSession(): Promise<SessionUser> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export async function setSessionOrg(sessionId: string, orgId: string) {
  await query("UPDATE sessions SET organization_id = $2 WHERE id = $1", [sessionId, orgId]);
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query("UPDATE sessions SET revoked_at = now() WHERE token_hash = $1", [sha256(token)]);
  jar.delete(SESSION_COOKIE);
}

/** Limita intentos fallidos: 8 por correo en 15 minutos. */
export async function tooManyAttempts(email: string): Promise<boolean> {
  const [r] = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM login_attempts
      WHERE email = $1 AND NOT success AND created_at > now() - interval '15 minutes'`,
    [email],
  );
  return r.n >= 8;
}
export async function recordAttempt(email: string, success: boolean) {
  await query("INSERT INTO login_attempts(email, ip, success) VALUES ($1,$2,$3)", [email, await clientIp(), success]);
}
