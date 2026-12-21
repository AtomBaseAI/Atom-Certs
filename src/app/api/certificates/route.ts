import { NextResponse } from "next/server";
import { audit, newId } from "@/lib/db";
import { generateCertCode } from "@/lib/cert-code";
import { getCertByCode, getTemplate, insertCertificate, queryCertificates } from "@/lib/repos";
import { firstZodError, issueSingleSchema } from "@/lib/schemas";
import { enforceRateLimit, jsonError, readJson, requireSession } from "@/lib/api";

export async function GET(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const sp = new URL(req.url).searchParams;
  const statusParam = sp.get("status") ?? "all";
  const status = (["all", "valid", "revoked", "expired", "expiring"] as const).includes(
    statusParam as "all"
  )
    ? (statusParam as "all" | "valid" | "revoked" | "expired" | "expiring")
    : "all";

  const result = await queryCertificates({
    query: sp.get("query")?.trim() || undefined,
    status,
    templateId: sp.get("templateId") ?? undefined,
    sort: (sp.get("sort") as "issued_desc" | "issued_asc" | "name_asc" | null) ?? "issued_desc",
    page: Number(sp.get("page") ?? 1),
    pageSize: Number(sp.get("pageSize") ?? 10),
  });

  return NextResponse.json({
    rows: result.rows,
    total: result.total,
    page: Number(sp.get("page") ?? 1),
    pageSize: Number(sp.get("pageSize") ?? 10),
  });
}

export async function POST(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const limited = enforceRateLimit(req, "issue", 60, 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = issueSingleSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));
  const data = parsed.data;

  const template = await getTemplate(data.templateId);
  if (!template) return jsonError(400, "Template not found");

  const expiresAt = data.expiresAt ?? null;
  if (expiresAt !== null && expiresAt <= Date.now()) {
    return jsonError(400, "Expiry date must be in the future");
  }

  // generate a collision-free public code
  let code = generateCertCode();
  for (let i = 0; i < 5 && (await getCertByCode(code)); i++) code = generateCertCode();

  const id = newId();
  const cert = {
    id,
    code,
    recipientName: data.recipientName,
    recipientEmail: data.recipientEmail,
    course: data.course,
    templateId: template.id,
    issuedAt: Date.now(),
    expiresAt,
    status: "active" as const,
    revokedAt: null,
    revokedReason: null,
    batchId: null,
  };
  await insertCertificate({ ...cert, createdBy: session.email });
  await audit(session.email, "issue_single", `${data.recipientName} (${code}) → ${template.name}`);

  return NextResponse.json({ cert: { ...cert, templateName: template.name } }, { status: 201 });
}
