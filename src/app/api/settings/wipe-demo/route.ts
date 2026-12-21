import { NextResponse } from "next/server";
import { audit, q1, qRun } from "@/lib/db";
import { jsonError, requireSession } from "@/lib/api";

// Remove seeded demo/sample certificates (meta.demo = true)
export async function POST() {
  const { session, response } = await requireSession();
  if (!session) return response;

  const DEMO = "SELECT COUNT(*)::int AS n FROM certificates WHERE meta::jsonb ->> 'demo' = 'true'";
  const countRow = (await q1<{ n: number }>(DEMO))!;
  if (countRow.n === 0) return jsonError(404, "No sample certificates to remove");

  await qRun("DELETE FROM certificates WHERE meta::jsonb ->> 'demo' = 'true'");
  await audit(session.email, "wipe_demo", `${countRow.n} sample certificate(s) removed`);
  return NextResponse.json({ ok: true, deleted: countRow.n });
}
