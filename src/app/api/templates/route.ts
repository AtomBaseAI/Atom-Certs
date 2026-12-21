import { NextResponse } from "next/server";
import { audit, newId } from "@/lib/db";
import { insertTemplate, listTemplates, templateUsageMap } from "@/lib/repos";
import { firstZodError, templateInputSchema } from "@/lib/schemas";
import { jsonError, readJson, requireSession } from "@/lib/api";

export async function GET() {
  const { session, response } = await requireSession();
  if (!session) return response;
  const usage = await templateUsageMap();
  const templates = (await listTemplates()).map((t) => ({ ...t, usageCount: usage.get(t.id) ?? 0 }));
  return NextResponse.json({ templates });
}

export async function POST(req: Request) {
  const { session, response } = await requireSession();
  if (!session) return response;

  const body = await readJson(req);
  const parsed = templateInputSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));

  const now = Date.now();
  const id = newId();
  await insertTemplate({ id, ...parsed.data, createdAt: now, updatedAt: now });
  await audit(session.email, "template_create", `${parsed.data.name} (${parsed.data.orientation})`);

  const templates = await listTemplates();
  const created = templates.find((t) => t.id === id);
  return NextResponse.json({ template: created }, { status: 201 });
}
