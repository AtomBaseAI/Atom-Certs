// Edge-safe session token utilities (HMAC-SHA256 via Web Crypto, no Node APIs).
// Used by both the proxy (route guarding) and API routes.

export const SESSION_COOKIE = "atom_session";
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();

function b64uEncode(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64uDecode(str: string): Uint8Array {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    // Fail loudly rather than signing with an unknown default
    throw new Error("SESSION_SECRET is missing or too short");
  }
  return secret;
}

async function hmacKey(usage: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage
  );
}

export async function signSession(
  payload: Omit<SessionPayload, "iat" | "exp">,
  ttlMs = SESSION_TTL_MS
): Promise<string> {
  const now = Date.now();
  const full: SessionPayload = { ...payload, iat: now, exp: now + ttlMs };
  const body = b64uEncode(encoder.encode(JSON.stringify(full)));
  const key = await hmacKey(["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return `${body}.${b64uEncode(new Uint8Array(sig))}`;
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  try {
    const key = await hmacKey(["verify"]);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      b64uDecode(sig) as unknown as ArrayBuffer,
      encoder.encode(body)
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64uDecode(body))) as SessionPayload;
    if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
