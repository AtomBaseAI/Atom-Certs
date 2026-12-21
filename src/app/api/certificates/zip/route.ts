import JSZip from "jszip";
import { audit } from "@/lib/db";
import { getCertsByIds, getCertsByBatch, getTemplate, organizationName } from "@/lib/repos";
import { renderCertificatePdf } from "@/lib/pdf";
import { firstZodError, zipSchema } from "@/lib/schemas";
import { enforceRateLimit, jsonError, originOf, readJson, requireSession } from "@/lib/api";

const MAX_ZIP = 300;

export async function POST(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const limited = enforceRateLimit(req, "zip", 10, 10 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = zipSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));

  let certs = parsed.data.ids
    ? await getCertsByIds(parsed.data.ids)
    : parsed.data.batchId
      ? await getCertsByBatch(parsed.data.batchId)
      : [];
  certs = certs.slice(0, MAX_ZIP);
  if (certs.length === 0) return jsonError(400, "No certificates selected");

  const verifyBase = originOf(req);
  const zip = new JSZip();
  const org = await organizationName();
  const manifest: string[] = ["code,recipient,email,course,issued,expires,status,filename"];

  const usedNames = new Set<string>();
  for (const cert of certs) {
    const template = await getTemplate(cert.templateId);
    if (!template) continue;
    const pdfBytes = await renderCertificatePdf(
      template,
      {
        code: cert.code,
        recipientName: cert.recipientName,
        recipientEmail: cert.recipientEmail,
        course: cert.course,
        issuedAt: cert.issuedAt,
        expiresAt: cert.expiresAt,
        organization: org,
      },
      verifyBase
    );
    let base = cert.code;
    let n = 2;
    while (usedNames.has(base)) base = `${cert.code}-${n++}`;
    usedNames.add(base);
    zip.file(`${base}.pdf`, pdfBytes);
    manifest.push(
      [
        cert.code,
        cert.recipientName,
        cert.recipientEmail ?? "",
        cert.course ?? "",
        new Date(cert.issuedAt).toISOString(),
        cert.expiresAt ? new Date(cert.expiresAt).toISOString() : "permanent",
        cert.status,
        `${base}.pdf`,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
  }
  zip.file("certificates-manifest.csv", manifest.join("\n"));

  const buf = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  await audit(session.email, "zip_download", `${certs.length} certificate(s)`);

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="atom-certs-${stamp}.zip"`,
      "Cache-Control": "no-store",
      "X-Cert-Count": String(certs.length),
    },
  });
}
