import { getCertById, getTemplate, organizationName } from "@/lib/repos";
import { renderCertificatePdf } from "@/lib/pdf";
import { enforceRateLimit, jsonError, originOf, requireSession } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const limited = enforceRateLimit(req, "pdf", 60, 60 * 1000);
  if (limited) return limited;

  const { id } = await params;
  const cert = await getCertById(id);
  if (!cert) return jsonError(404, "Certificate not found");
  const template = await getTemplate(cert.templateId);
  if (!template) return jsonError(404, "Template for this certificate was deleted");

  const pdfBytes = await renderCertificatePdf(
    template,
    {
      code: cert.code,
      recipientName: cert.recipientName,
      recipientEmail: cert.recipientEmail,
      course: cert.course,
      issuedAt: cert.issuedAt,
      expiresAt: cert.expiresAt,
      organization: await organizationName(),
    },
    originOf(req)
  );

  const dl = new URL(req.url).searchParams.get("dl") === "1";
  const filename = `certificate-${cert.code}.pdf`;
  return new Response(new Uint8Array(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${dl ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
