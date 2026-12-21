import "server-only";
import { NextResponse } from "next/server";
import { getSession } from "./auth";
import type { SessionPayload } from "./session";
import { clientIp, rateLimit } from "./rate-limit";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

export async function requireSession(): Promise<
  { session: SessionPayload; response: null } | { session: null; response: NextResponse }
> {
  const session = await getSession();
  if (!session) return { session: null, response: jsonError(401, "Unauthorized") };
  return { session, response: null };
}

export async function readJson<T = unknown>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

// Enforce a rate limit and return a 429 response when exceeded.
export function enforceRateLimit(
  req: Request,
  bucket: string,
  max: number,
  windowMs: number
): NextResponse | null {
  const res = rateLimit(`${bucket}:${clientIp(req)}`, max, windowMs);
  if (!res.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down.", retryAfterSec: res.retryAfterSec },
      { status: 429, headers: { "Retry-After": String(res.retryAfterSec) } }
    );
  }
  return null;
}

export function originOf(req: Request): string {
  try {
    return new URL(req.url).origin;
  } catch {
    return "";
  }
}
