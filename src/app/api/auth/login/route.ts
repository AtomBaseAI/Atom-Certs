import { NextResponse } from "next/server";
import {
  getAdminByEmail,
  issueSession,
  registerFailedLogin,
  registerSuccessfulLogin,
  verifyPassword,
} from "@/lib/auth";
import { audit } from "@/lib/db";
import { clientIp, rateLimit, resetLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/schemas";;
import { enforceRateLimit, jsonError, readJson } from "@/lib/api";

// Dummy hash so requests for unknown emails cost the same as real ones (timing hardening)
const DUMMY_HASH = "$2a$10$N9qo8uLOickgx2ZMRZoMye.IjPeGqBQELfD6EVvBGH5kxTfVYJHZW";

export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "login:ip", 10, 5 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    // Do not reveal whether it was email or password formatting
    return jsonError(400, "Invalid email or password");
  }
  const { email, password } = parsed.data;
  const emailKey = email.trim().toLowerCase();

  const perEmail = rateLimit(`login:email:${emailKey}`, 8, 15 * 60 * 1000);
  if (!perEmail.ok) {
    return NextResponse.json(
      { error: "Too many attempts for this account. Try again later.", retryAfterSec: perEmail.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(perEmail.retryAfterSec) } }
    );
  }

  const admin = await getAdminByEmail(emailKey);
  if (!admin) {
    await verifyPassword(password, DUMMY_HASH);
    await audit(clientIp(req), "login_failed", `unknown email (${emailKey.slice(0, 3)}***)`);
    return jsonError(401, "Invalid email or password");
  }

  const now = Date.now();
  if (admin.lockout_until && admin.lockout_until > now) {
    const retryAfterSec = Math.ceil((admin.lockout_until - now) / 1000);
    return NextResponse.json(
      {
        error: "Account temporarily locked after too many failed attempts.",
        locked: true,
        retryAfterSec,
      },
      { status: 423, headers: { "Retry-After": String(retryAfterSec) } }
    );
  }

  const ok = await verifyPassword(password, admin.password_hash);
  if (!ok) {
    const { locked } = await registerFailedLogin(admin);
    await audit(admin.email, "login_failed", `bad password from ${clientIp(req)}${locked ? " (account locked)" : ""}`);
    if (locked) {
      return jsonError(423, "Too many failed attempts. Account locked for 15 minutes.", { locked: true });
    }
    return jsonError(401, "Invalid email or password");
  }

  await registerSuccessfulLogin(admin.id);
  resetLimit(`login:email:${emailKey}`);
  await issueSession({ id: admin.id, email: admin.email, name: admin.name });
  await audit(admin.email, "login_success", `ip ${clientIp(req)}`);

  return NextResponse.json({ ok: true, admin: { email: admin.email, name: admin.name } });
}
