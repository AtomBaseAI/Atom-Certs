import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { getCertById, restoreCert } from "@/lib/repos";
import { jsonError, requireSession } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;

  const cert = await getCertById(id);
  if (!cert) return jsonError(404, "Certificate not found");
  if (cert.status !== "revoked") return jsonError(409, "Certificate is not revoked");

  await restoreCert(id);
  await audit(session.email, "restore", `${cert.recipientName} (${cert.code})`);
  return NextResponse.json({ ok: true });
}
