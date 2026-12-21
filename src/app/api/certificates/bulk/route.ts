import { NextResponse } from "next/server";
import { audit, multiRowInsert, newId, sql } from "@/lib/db";
import { generateCertCode } from "@/lib/cert-code";
import { getTemplate } from "@/lib/repos";
import { bulkIssueSchema, firstZodError } from "@/lib/schemas";
import { enforceRateLimit, jsonError, readJson, requireSession } from "@/lib/api";

const CERT_COLS = "id, code, recipient_name, recipient_email, course, template_id, issued_at, expires_at, status, batch_id, created_by";

export async function POST(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const limited = enforceRateLimit(req, "bulk", 10, 10 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(req);
  const parsed = bulkIssueSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));
  const { templateId, rows } = parsed.data;

  const template = await getTemplate(templateId);
  if (!template) return jsonError(400, "Template not found");

  const batchId = newId();
  const created: { id: string; code: string; name: string; email: string | null }[] = [];
  const failed: { name: string; reason: string }[] = [];

  // Filter invalid rows first, then generate collision-free codes: pick candidates,
  // check them all with ONE query, regenerate only the (rare) collisions.
  const valid = rows.filter((row) => {
    if (row.name.length > 120) {
      failed.push({ name: row.name, reason: "Name too long" });
      return false;
    }
    return true;
  });

  let candidates = valid.map((row) => ({ row, code: generateCertCode() }));
  for (let round = 0; round < 5 && candidates.length > 0; round++) {
    const existingRows = (await sql.unsafe(
      "SELECT code FROM certificates WHERE code = ANY($1::text[])",
      [candidates.map((c) => c.code)]
    )) as unknown as { code: string }[];
    const existing = new Set(existingRows.map((r) => r.code));
    if (existing.size === 0) break;
    candidates = candidates.map((c) => (existing.has(c.code) ? { ...c, code: generateCertCode() } : c));
  }

  const now = Date.now();
  const certValues = candidates.map(({ row, code }) => {
    const id = newId();
    created.push({ id, code, name: row.name, email: row.email });
    return [id, code, row.name, row.email, row.course, templateId, now, row.expiresAt ?? null, "active", batchId, session.email];
  });

  // One atomic transaction: batch record first (FK target), then all certificates.
  await sql.begin(async (t) => {
    await t.unsafe(
      "INSERT INTO batches (id, mode, count, template_id, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6)",
      [batchId, "bulk", created.length, templateId, session.email, Date.now()]
    );
    if (certValues.length > 0) {
      const ins = multiRowInsert("certificates", CERT_COLS, certValues);
      await t.unsafe(ins.text, ins.params as never[]);
    }
  });
  await audit(session.email, "issue_bulk", `${created.length} certificate(s) via CSV → ${template.name}`);

  return NextResponse.json(
    { batchId, created, failed, template: { id: template.id, name: template.name } },
    { status: 201 }
  );
}
