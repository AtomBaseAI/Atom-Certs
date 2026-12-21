import { NextResponse } from "next/server";
import { getAdminByEmail, hashPassword, verifyPassword } from "@/lib/auth";
import { audit, qRun } from "@/lib/db";
import { changePasswordSchema, firstZodError } from "@/lib/schemas";
import { enforceRateLimit, jsonError, readJson, requireSession } from "@/lib/api";

export async function POST(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const limited = enforceRateLimit(req, "pwchange", 5, 15 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));

  const admin = await getAdminByEmail(session.email);
  if (!admin) return jsonError(401, "Unauthorized");

  const ok = await verifyPassword(parsed.data.currentPassword, admin.password_hash);
  if (!ok) return jsonError(400, "Current password is incorrect");

  const hash = await hashPassword(parsed.data.newPassword);
  await qRun("UPDATE admins SET password_hash = $1, updated_at = $2 WHERE id = $3", [hash, Date.now(), admin.id]);
  await audit(session.email, "password_change");

  return NextResponse.json({ ok: true });
}
