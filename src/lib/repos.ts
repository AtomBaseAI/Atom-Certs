import "server-only";
import { getSetting, q1, qAll, qRun, sql } from "./db";
import type { CertRow, TemplateDef, TemplateInput } from "./types";

/** Minimal structural type so the same helpers work inside sql.begin() transactions. */
type Exec = { unsafe(query: string, params?: unknown[]): Promise<unknown[]> };

interface TemplateRow {
  id: string;
  name: string;
  orientation: string;
  background: string;
  elements: string;
  created_at: number;
  updated_at: number;
}

export function rowToTemplate(row: TemplateRow): TemplateDef {
  return {
    id: row.id,
    name: row.name,
    orientation: row.orientation as TemplateDef["orientation"],
    background: JSON.parse(row.background),
    elements: JSON.parse(row.elements),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTemplates(): Promise<TemplateDef[]> {
  const rows = await qAll<TemplateRow>("SELECT * FROM templates ORDER BY updated_at DESC");
  return rows.map(rowToTemplate);
}

export async function getTemplate(id: string): Promise<TemplateDef | null> {
  const row = await q1<TemplateRow>("SELECT * FROM templates WHERE id = $1", [id]);
  return row ? rowToTemplate(row) : null;
}

export async function insertTemplate(t: TemplateInput & { id: string; createdAt: number; updatedAt: number }) {
  await qRun(
    "INSERT INTO templates (id, name, orientation, background, elements, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [t.id, t.name, t.orientation, JSON.stringify(t.background), JSON.stringify(t.elements), t.createdAt, t.updatedAt]
  );
}

export async function updateTemplate(id: string, t: TemplateInput, updatedAt: number) {
  await qRun(
    "UPDATE templates SET name=$1, orientation=$2, background=$3, elements=$4, updated_at=$5 WHERE id=$6",
    [t.name, t.orientation, JSON.stringify(t.background), JSON.stringify(t.elements), updatedAt, id]
  );
}

export async function deleteTemplate(id: string) {
  await qRun("DELETE FROM templates WHERE id = $1", [id]);
}

export async function templateUsageCount(id: string): Promise<number> {
  const row = await q1<{ n: number }>("SELECT COUNT(*)::int AS n FROM certificates WHERE template_id = $1", [id]);
  return row?.n ?? 0;
}

export async function templateUsageMap(): Promise<Map<string, number>> {
  const rows = await qAll<{ template_id: string; n: number }>(
    "SELECT template_id, COUNT(*)::int AS n FROM certificates GROUP BY template_id"
  );
  return new Map(rows.map((r) => [r.template_id, r.n]));
}

// ---- certificates ----

interface CertDbRow {
  id: string;
  code: string;
  recipient_name: string;
  recipient_email: string | null;
  course: string | null;
  template_id: string;
  issued_at: number;
  expires_at: number | null;
  status: string;
  revoked_at: number | null;
  revoked_reason: string | null;
  batch_id: string | null;
  meta: string | null;
  template_name: string | null;
  template_orientation: string | null;
}

function toCertRow(r: CertDbRow): CertRow {
  return {
    id: r.id,
    code: r.code,
    recipientName: r.recipient_name,
    recipientEmail: r.recipient_email,
    course: r.course,
    templateId: r.template_id,
    issuedAt: r.issued_at,
    expiresAt: r.expires_at,
    status: r.status as CertRow["status"],
    revokedAt: r.revoked_at,
    revokedReason: r.revoked_reason,
    batchId: r.batch_id,
    templateName: r.template_name,
    templateOrientation: (r.template_orientation as CertRow["templateOrientation"]) ?? null,
  };
}

const CERT_SELECT = `SELECT c.*, t.name AS template_name, t.orientation AS template_orientation
  FROM certificates c LEFT JOIN templates t ON t.id = c.template_id`;

export interface CertQuery {
  query?: string;
  status?: "all" | "valid" | "revoked" | "expired" | "expiring";
  templateId?: string;
  sort?: "issued_desc" | "issued_asc" | "name_asc";
  page?: number;
  pageSize?: number;
}

export async function queryCertificates(q: CertQuery): Promise<{ rows: CertRow[]; total: number }> {
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (q.query) {
    where.push(
      `(c.recipient_name ILIKE $${params.length + 1} OR c.code ILIKE $${params.length + 2} OR COALESCE(c.recipient_email,'') ILIKE $${params.length + 3} OR COALESCE(c.course,'') ILIKE $${params.length + 4})`
    );
    const like = `%${q.query}%`;
    params.push(like, like, like, like);
  }
  const now = Date.now();
  if (q.status === "revoked") where.push("c.status = 'revoked'");
  else if (q.status === "expired") where.push(`c.status = 'active' AND c.expires_at IS NOT NULL AND c.expires_at < $${params.length + 1}`);
  else if (q.status === "expiring")
    where.push(`c.status = 'active' AND c.expires_at IS NOT NULL AND c.expires_at >= $${params.length + 1} AND c.expires_at <= $${params.length + 2}`);
  else if (q.status === "valid")
    where.push(`c.status = 'active' AND (c.expires_at IS NULL OR c.expires_at >= $${params.length + 1})`);

  if (q.status === "expired" || q.status === "expiring") params.push(now);
  if (q.status === "expiring") params.push(now + 30 * 86400000);
  else if (q.status === "valid") params.push(now);

  if (q.templateId && q.templateId !== "all") {
    where.push(`c.template_id = $${params.length + 1}`);
    params.push(q.templateId);
  }

  const whereSql = where.length ? "WHERE " + where.join(" AND ") : "";
  const orderSql =
    q.sort === "issued_asc" ? "c.issued_at ASC" : q.sort === "name_asc" ? "lower(c.recipient_name) ASC" : "c.issued_at DESC";

  const totalRow = await q1<{ n: number }>(`SELECT COUNT(*)::int AS n FROM certificates c ${whereSql}`, params);
  const pageSize = Math.min(Math.max(q.pageSize ?? 10, 5), 100);
  const page = Math.max(q.page ?? 1, 1);
  const rows = await qAll<CertDbRow>(
    `${CERT_SELECT} ${whereSql} ORDER BY ${orderSql} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, (page - 1) * pageSize]
  );

  return { rows: rows.map(toCertRow), total: totalRow?.n ?? 0 };
}

export async function getCertByCode(code: string): Promise<CertRow | null> {
  const row = await q1<CertDbRow>(`${CERT_SELECT} WHERE c.code = $1`, [code]);
  return row ? toCertRow(row) : null;
}

export async function getCertById(id: string): Promise<CertRow | null> {
  const row = await q1<CertDbRow>(`${CERT_SELECT} WHERE c.id = $1`, [id]);
  return row ? toCertRow(row) : null;
}

export async function insertCertificate(
  c: CertRow & { meta?: string | null; createdBy?: string },
  exec: Exec = sql as unknown as Exec
) {
  await exec.unsafe(
    `INSERT INTO certificates (id, code, recipient_name, recipient_email, course, template_id, issued_at, expires_at, status, batch_id, meta, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10,$11)`,
    [c.id, c.code, c.recipientName, c.recipientEmail, c.course, c.templateId, c.issuedAt, c.expiresAt, c.batchId, c.meta ?? null, c.createdBy ?? null]
  );
}

export async function revokeCert(id: string, reason: string, actor: string) {
  await qRun(
    "UPDATE certificates SET status='revoked', revoked_at=$1, revoked_reason=$2, revoked_by=$3 WHERE id=$4 AND status='active'",
    [Date.now(), reason || null, actor, id]
  );
}

export async function restoreCert(id: string) {
  await qRun(
    "UPDATE certificates SET status='active', revoked_at=NULL, revoked_reason=NULL, revoked_by=NULL WHERE id=$1",
    [id]
  );
}

export async function deleteCert(id: string) {
  await qRun("DELETE FROM certificates WHERE id = $1", [id]);
}

export async function getCertsByIds(ids: string[]): Promise<CertRow[]> {
  if (ids.length === 0) return [];
  const rows = await qAll<CertDbRow>(`${CERT_SELECT} WHERE c.id = ANY($1::text[])`, [ids]);
  const map = new Map(rows.map((r) => [r.id, toCertRow(r)]));
  return ids.map((i) => map.get(i)).filter((r): r is CertRow => Boolean(r));
}

export async function getCertsByBatch(batchId: string): Promise<CertRow[]> {
  const rows = await qAll<CertDbRow>(`${CERT_SELECT} WHERE c.batch_id = $1 ORDER BY lower(c.recipient_name) ASC`, [batchId]);
  return rows.map(toCertRow);
}

export async function organizationName(): Promise<string> {
  return (await getSetting("organization_name")) ?? "Atom Certs";
}
