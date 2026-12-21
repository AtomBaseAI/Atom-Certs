import { NextResponse } from "next/server";
import { audit, setSetting } from "@/lib/db";;
import { organizationName } from "@/lib/repos";
import { firstZodError, settingsSchema } from "@/lib/schemas";
import { jsonError, readJson, requireSession } from "@/lib/api";

export async function GET() {
  const { session, response } = await requireSession();
  if (!session) return response;
  return NextResponse.json({
    organizationName: await organizationName(),
    adminEmail: session.email,
    adminName: session.name,
  });
}

export async function PUT(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const body = await readJson(req);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));
  await setSetting("organization_name", parsed.data.organizationName);
  await audit(session.email, "settings_update", `organization="${parsed.data.organizationName}"`);
  return NextResponse.json({ ok: true, organizationName: parsed.data.organizationName });
}
