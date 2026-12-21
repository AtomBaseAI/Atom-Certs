import "server-only";
import { NextResponse } from "next/server";
import { normalizeCode } from "@/lib/cert-code";
import { getCertByCode, getTemplate, organizationName } from "@/lib/repos";
import { effectiveStatus } from "@/lib/types";
import { enforceRateLimit, jsonError } from "@/lib/api";

// Public certificate verification — no auth, but rate limited.
export async function sharedVerify(code: string, req: Request) {
  const limited = enforceRateLimit(req, "verify", 60, 60 * 1000);
  if (limited) return limited;

  const normalized = normalizeCode(code ?? "");
  if (!normalized) return jsonError(400, "Certificate ID is required");
  if (normalized.length > 40) return jsonError(400, "Certificate ID is too long");

  const cert = await getCertByCode(normalized);
  if (!cert) {
    return NextResponse.json({ found: false, status: "not_found" });
  }
  const status = effectiveStatus(cert);
  const template = await getTemplate(cert.templateId);
  return NextResponse.json({
    found: true,
    status,
    cert: {
      code: cert.code,
      recipientName: cert.recipientName,
      course: cert.course,
      issuedAt: cert.issuedAt,
      expiresAt: cert.expiresAt,
      status,
      revokedReason: cert.status === "revoked" ? cert.revokedReason : null,
    },
    template: template
      ? {
          id: template.id,
          name: template.name,
          orientation: template.orientation,
          background: template.background,
          elements: template.elements,
        }
      : null,
    organization: await organizationName(),
  });
}
