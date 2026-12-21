import { NextResponse } from "next/server";
import { q1, qAll } from "@/lib/db";
import { requireSession } from "@/lib/api";

interface CertRow {
  id: string;
  code: string;
  recipient_name: string;
  course: string | null;
  template_name: string | null;
  issued_at: number;
  expires_at: number | null;
  status: string;
}

export async function GET(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const sp = new URL(req.url).searchParams;
  const days = [7, 30, 90, 365].includes(Number(sp.get("days"))) ? Number(sp.get("days")) : 30;
  const now = Date.now();
  const rangeStart = now - days * 86400000;
  const prevStart = rangeStart - days * 86400000;

  const totals = (await q1<{
    total: number; valid: number; revoked: number; expired: number; expiringSoon: number; permanent: number;
  }>(
    `SELECT
      COUNT(*)::int AS total,
      COALESCE(SUM(CASE WHEN status='active' AND (expires_at IS NULL OR expires_at >= $1) THEN 1 ELSE 0 END), 0)::int AS valid,
      COALESCE(SUM(CASE WHEN status='revoked' THEN 1 ELSE 0 END), 0)::int AS revoked,
      COALESCE(SUM(CASE WHEN status='active' AND expires_at IS NOT NULL AND expires_at < $2 THEN 1 ELSE 0 END), 0)::int AS expired,
      COALESCE(SUM(CASE WHEN status='active' AND expires_at IS NOT NULL AND expires_at >= $3 AND expires_at <= $4 THEN 1 ELSE 0 END), 0)::int AS "expiringSoon",
      COALESCE(SUM(CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END), 0)::int AS permanent
    FROM certificates`,
    [now, now, now, now + 30 * 86400000]
  ))!;

  const templateCount = (await q1<{ n: number }>("SELECT COUNT(*)::int AS n FROM templates"))!.n;
  const issuedInRange = (await q1<{ n: number }>("SELECT COUNT(*)::int AS n FROM certificates WHERE issued_at >= $1", [rangeStart]))!.n;
  const issuedPrevRange = (await q1<{ n: number }>("SELECT COUNT(*)::int AS n FROM certificates WHERE issued_at >= $1 AND issued_at < $2", [prevStart, rangeStart]))!.n;

  // daily series (issued & revoked) over the selected range — UTC day boundaries
  const dailyRows = await qAll<{ day: string; issued: number; revoked: number }>(
    `SELECT to_char(to_timestamp(d / 1000) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
       (SELECT COUNT(*)::int FROM certificates c
         WHERE to_char(to_timestamp(c.issued_at / 1000) AT TIME ZONE 'UTC', 'YYYY-MM-DD')
             = to_char(to_timestamp(d / 1000) AT TIME ZONE 'UTC', 'YYYY-MM-DD')) AS issued,
       (SELECT COUNT(*)::int FROM certificates c
         WHERE c.revoked_at IS NOT NULL
           AND to_char(to_timestamp(c.revoked_at / 1000) AT TIME ZONE 'UTC', 'YYYY-MM-DD')
             = to_char(to_timestamp(d / 1000) AT TIME ZONE 'UTC', 'YYYY-MM-DD')) AS revoked
     FROM generate_series($1::bigint, $2::bigint, 86400000::bigint) AS g(d)`,
    [rangeStart, now]
  );
  const dailySeries = dailyRows.map((r) => ({ date: r.day, issued: r.issued, revoked: r.revoked }));

  // monthly series (last 12 months)
  const monthRows = await qAll<{ m: string; issued: number }>(
    `SELECT to_char(to_timestamp(issued_at / 1000) AT TIME ZONE 'UTC', 'YYYY-MM') AS m,
            COUNT(*)::int AS issued
     FROM certificates
     WHERE issued_at >= $1
     GROUP BY m ORDER BY m`,
    [now - 365 * 86400000]
  );

  const byTemplateRows = await qAll<{ name: string; orientation: string; count: number }>(
    `SELECT t.name AS name, t.orientation AS orientation, COUNT(c.id)::int AS count
     FROM templates t LEFT JOIN certificates c ON c.template_id = t.id
     GROUP BY t.id, t.name, t.orientation ORDER BY count DESC`
  );

  const statusSplit = [
    { name: "Valid", value: totals.valid ?? 0, key: "valid" },
    { name: "Revoked", value: totals.revoked ?? 0, key: "revoked" },
    { name: "Expired", value: totals.expired ?? 0, key: "expired" },
  ];

  const recent = await qAll<CertRow>(
    `SELECT c.id, c.code, c.recipient_name, c.course, c.issued_at, c.expires_at, c.status, t.name AS template_name
     FROM certificates c LEFT JOIN templates t ON t.id = c.template_id
     ORDER BY c.issued_at DESC LIMIT 8`
  );

  const activity = await qAll<{ ts: number; actor: string | null; action: string; detail: string | null }>(
    "SELECT ts, actor, action, detail FROM audit_log ORDER BY ts DESC LIMIT 12"
  );

  return NextResponse.json({
    totals: {
      total: totals.total ?? 0,
      valid: totals.valid ?? 0,
      revoked: totals.revoked ?? 0,
      expired: totals.expired ?? 0,
      expiringSoon: totals.expiringSoon ?? 0,
      permanent: totals.permanent ?? 0,
      limited: (totals.total ?? 0) - (totals.permanent ?? 0),
      templates: templateCount,
    },
    range: { days, issued: issuedInRange, prevIssued: issuedPrevRange },
    dailySeries,
    monthlySeries: monthRows,
    byTemplate: byTemplateRows,
    statusSplit,
    recent: recent.map((r) => ({
      id: r.id,
      code: r.code,
      recipientName: r.recipient_name,
      course: r.course,
      issuedAt: r.issued_at,
      expiresAt: r.expires_at,
      status: r.status,
      templateName: r.template_name,
    })),
    activity,
  });
}
