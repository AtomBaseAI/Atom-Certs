import { NextResponse } from "next/server";
import { audit } from "@/lib/db";
import { deleteTemplate, getTemplate, templateUsageCount, updateTemplate } from "@/lib/repos";
import { firstZodError, templateInputSchema } from "@/lib/schemas";
import { jsonError, readJson, requireSession } from "@/lib/api";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;
  const template = await getTemplate(id);
  if (!template) return jsonError(404, "Template not found");
  return NextResponse.json({ template });
}

export async function PUT(req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;
  const existing = await getTemplate(id);
  if (!existing) return jsonError(404, "Template not found");

  const body = await readJson(req);
  const parsed = templateInputSchema.safeParse(body);
  if (!parsed.success) return jsonError(400, firstZodError(parsed.error));

  await updateTemplate(id, parsed.data, Date.now());
  await audit(session.email, "template_update", parsed.data.name);
  return NextResponse.json({ template: await getTemplate(id) });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;
  const existing = await getTemplate(id);
  if (!existing) return jsonError(404, "Template not found");

  const inUse = await templateUsageCount(id);
  if (inUse > 0) {
    return jsonError(409, `This template is used by ${inUse} certificate(s) and cannot be deleted`);
  }
  await deleteTemplate(id);
  await audit(session.email, "template_delete", existing.name);
  return NextResponse.json({ ok: true });
}
