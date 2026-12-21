import "server-only";
import { cookies, headers } from "next/headers";
import bcrypt from "bcryptjs";
import { q1, qRun } from "./db";
import { SESSION_COOKIE, SESSION_TTL_MS, signSession, verifySession, type SessionPayload } from "./session";

// ---- Account lockout (DB-backed, survives restarts) ----
export const LOCKOUT_THRESHOLD = 8; // consecutive failures
export const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

export interface AdminRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  failed_attempts: number;
  lockout_until: number | null;
}

export async function getAdminByEmail(email: string): Promise<AdminRow | null> {
  return q1<AdminRow>("SELECT * FROM admins WHERE lower(email) = lower($1)", [email.trim()]);
}

export async function registerFailedLogin(admin: AdminRow): Promise<{ locked: boolean; lockoutUntil: number | null }> {
  const attempts = admin.failed_attempts + 1;
  const lock = attempts >= LOCKOUT_THRESHOLD;
  const lockoutUntil = lock ? Date.now() + LOCKOUT_MS : admin.lockout_until;
  await qRun(
    "UPDATE admins SET failed_attempts = $1, lockout_until = $2, updated_at = $3 WHERE id = $4",
    [lock ? 0 : attempts, lockoutUntil, Date.now(), admin.id]
  );
  return { locked: lock, lockoutUntil };
}

export async function registerSuccessfulLogin(adminId: string): Promise<void> {
  await qRun("UPDATE admins SET failed_attempts = 0, lockout_until = NULL, updated_at = $1 WHERE id = $2", [
    Date.now(),
    adminId,
  ]);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

// ---- Session cookie helpers (route handlers / server components) ----

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/**
 * Cookie attributes adapt to the serving context:
 * - HTTPS (preview gateway / production): SameSite=None + Secure, so the session
 *   survives inside cross-site preview iframes where browsers withhold Lax cookies.
 * - Plain HTTP (localhost dev): SameSite=Lax, non-secure (None+Secure is dropped
 *   on insecure origins).
 */
export async function sessionCookieOptions() {
  const h = await headers();
  const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  const isHttps = proto === "https" || h.get("x-forwarded-ssl") === "on";
  return {
    httpOnly: true,
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  };
}

export async function issueSession(admin: { id: string; email: string; name: string }) {
  const token = await signSession({ sub: admin.id, email: admin.email, name: admin.name });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, await sessionCookieOptions());
}

export async function clearSession() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { ...(await sessionCookieOptions()), maxAge: 0 });
}
