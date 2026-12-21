import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { getCertById, revokeCert } from "@/lib/repos";
import { firstZodError, revokeSchema } from "@/lib/schemas";
import { jsonError, readJson, requireSession } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;

  const body = await readJson(req);
  const parsed = revokeSchema.safeParse(body ?? {});
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));

  const cert = await getCertById(id);
  if (!cert) return jsonError(404, "Certificate not found");
  if (cert.status === "revoked") return jsonError(409, "Certificate is already revoked");

  await revokeCert(id, parsed.data.reason, session.email);
  await audit(session.email, "revoke", `${cert.recipientName} (${cert.code})${parsed.data.reason ? " — " + parsed.data.reason : ""}`);
  return NextResponse.json({ ok: true });
}
