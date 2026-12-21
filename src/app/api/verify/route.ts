
import { sharedVerify } from "@/lib/verify";


export async function POST(req: Request) {
  const body = await readJsonCode(req);
  return sharedVerify(body, req);
}

export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("id") ?? "";
  return sharedVerify(code, req);
}

async function readJsonCode(req: Request): Promise<string> {
  try {
    const body = (await req.json()) as { code?: string };
    return body?.code ?? "";
  } catch {
    return "";
  }
}

