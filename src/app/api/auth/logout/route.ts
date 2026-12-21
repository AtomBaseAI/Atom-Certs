import { NextResponse } from "next/server";
import { clearSession, getSession } from "@/lib/auth";
import { audit } from "@/lib/db";

export async function POST() {
  const session = await getSession();
  if (session) await audit(session.email, "logout");
  await clearSession();
  return NextResponse.json({ ok: true });
}
