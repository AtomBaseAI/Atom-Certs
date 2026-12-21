import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { deleteCert, getCertById } from "@/lib/repos";
import { jsonError, requireSession } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

// Permanently remove a certificate (admin housekeeping)
export async function DELETE(_req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;
  const cert = await getCertById(id);
  if (!cert) return jsonError(404, "Certificate not found");
  await deleteCert(id);
  await audit(session.email, "cert_delete", `${cert.recipientName} (${cert.code})`);
  return NextResponse.json({ ok: true });
}
