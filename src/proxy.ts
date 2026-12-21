import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Route protection + cross-site request protection.
// (Next.js 16: this file replaces the old middleware.ts convention.)

const STATIC_RE = /^\/(?:_next\/static|_next\/image|favicon\.ico|.*\.(?:png|jpg|jpeg|svg|ico|txt|xml|webmanifest|woff2?)$)/i;

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1) CSRF hardening: browsers always send Sec-Fetch-Site; reject cross-site mutations.
  //    (Requests from inside the preview iframe to its own origin are still "same-origin".)
  if (!pathname.startsWith("/_next") && ["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const site = req.headers.get("sec-fetch-site");
    if (site && site !== "same-origin" && site !== "same-site" && site !== "none") {
      return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
    }
  }

  // 2) Auth gate for the dashboard area.
  //    Build the redirect URL from forwarded headers so the Location keeps the
  //    public https scheme/host behind the preview gateway (an absolute URL is
  //    required here, but a scheme/host mismatch would cause redirect loops).
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
    if (!session) {
      const proto =
        req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
        req.nextUrl.protocol.replace(":", "");
      const host =
        req.headers.get("x-forwarded-host")?.split(",")[0].trim() ||
        req.headers.get("host") ||
        req.nextUrl.host;
      return NextResponse.redirect(new URL("/?login=1", `${proto}://${host}`), {
        headers: { "Cache-Control": "no-store" },
      });
    }
    const res = NextResponse.next();
    res.headers.set("x-atom-session", "1");
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  // 3) Never cache authenticated API responses
  if (pathname.startsWith("/api/")) {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  if (STATIC_RE.test(pathname)) return NextResponse.next();
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
