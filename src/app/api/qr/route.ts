import { qrPngResponse } from "@/lib/qr";
import { enforceRateLimit } from "@/lib/api";

export async function GET(req: Request) {
  const limited = enforceRateLimit(req, "qr", 120, 60 * 1000);
  if (limited) return limited;

  const params = new URL(req.url).searchParams;
  const data = params.get("d") ?? "";
  const dark = params.get("dark") ?? "#111111";
  return qrPngResponse(data, dark);
}
