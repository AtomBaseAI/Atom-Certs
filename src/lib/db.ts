import "server-only";
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import bcrypt from "bcryptjs";

/**
 * Postgres (Neon) client.
 * - prepare:false → unnamed statements, required behind Neon's PgBouncer pooler.
 * - ssl "require" per the Neon connection string.
 */
export const sql = postgres(process.env.DATABASE_URL ?? "", {
  prepare: false,
  ssl: "require",
  max: 5,
  idle_timeout: 30,
  connect_timeout: 15,
  // Parse int8 (BIGINT) as JS number instead of string — epoch-ms timestamps and
  // COUNT/SUM results must stay numeric for JSON responses.
  types: {
    bigint: {
      to: 20,
      from: [20],
      serialize: (x: number) => String(x),
      parse: (x: string) => Number(x),
    },
  },
});

/** Build a multi-row INSERT (explicit $n placeholders) for use with sql.unsafe / tx.unsafe. */
export function multiRowInsert(table: string, cols: string, rows: unknown[][]): { text: string; params: unknown[] } {
  const width = cols.split(",").length;
  const values = rows
    .map((_, i) => `(${Array.from({ length: width }, (_, j) => `$${i * width + j + 1}`).join(",")})`)
    .join(",");
  return { text: `INSERT INTO ${table} (${cols}) VALUES ${values}`, params: rows.flat() };
}

// ---- low-level helpers (await the one-time schema init first) ----

export async function qAll<T>(text: string, params: unknown[] = []): Promise<T[]> {
  await dbReady();
  return (await sql.unsafe(text, params as never[])) as unknown as T[];
}

export async function q1<T>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await qAll<T>(text, params);
  return rows[0] ?? null;
}

export async function qRun(text: string, params: unknown[] = []): Promise<void> {
  await dbReady();
  await sql.unsafe(text, params as never[]);
}

// ---- one-time schema init + seed ----

let readyPromise: Promise<void> | null = null;

function ensureSchema(): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      // Strip line comments FIRST (they may contain ';'), then split statements.
      const ddl = fs
        .readFileSync(path.join(process.cwd(), "src", "lib", "schema.sql"), "utf8")
        .replace(/--[^\n]*/g, "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean);
      for (const stmt of ddl) await sql.unsafe(stmt);
      await seedIfEmpty();
    })().catch((err) => {
      readyPromise = null; // allow retry on next request
      throw err;
    });
  }
  return readyPromise;
}

export function dbReady(): Promise<void> {
  return ensureSchema();
}

export async function seedIfEmpty(): Promise<void> {
  const row = (await sql.unsafe("SELECT COUNT(*)::int AS n FROM admins")) as unknown as { n: number }[];
  if (row[0].n > 0) return;

  if (process.env.FORCE_RESEED === "1") {
    await sql`TRUNCATE audit_log, certificates, batches, templates, settings, admins`;
  }

  const ADMIN_EMAIL = "superadmin@atomcode.dev";
  const ADMIN_PASSWORD = "Mr@1811321";
  const now = Date.now();

  await sql`INSERT INTO admins (id, email, password_hash, name, failed_attempts, created_at, updated_at)
    VALUES (${crypto.randomUUID()}, ${ADMIN_EMAIL}, ${bcrypt.hashSync(ADMIN_PASSWORD, 10)}, ${"Super Admin"}, 0, ${now}, ${now})`;
  await sql`INSERT INTO settings (key, value) VALUES (${"organization_name"}, ${"Atom Code Academy"})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;

  // deterministic code generator (same distribution as the original seed script)
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let seedState = 42;
  const rnd = () => {
    seedState = (seedState * 1103515245 + 12345) % 2147483648;
    return seedState / 2147483648;
  };
  const grp = () => {
    let s = "";
    for (let i = 0; i < 4; i++) s += ALPHA[Math.floor(rnd() * ALPHA.length)];
    return s;
  };
  const code = () => `ATOM-${grp()}-${grp()}-${grp()}`;

  // ---- starter templates (identical designs to the original seed) ----
  const T = {
    aurora: {
      name: "Aurora Violet",
      orientation: "landscape",
      background: {
        type: "gradient",
        gradient: { angle: 135, stops: [{ color: "#150b2e", pos: 0 }, { color: "#2a1258", pos: 45 }, { color: "#5b1bb8", pos: 100 }] },
      },
      elements: [
        { id: "f1", type: "rect", x: 30, y: 30, w: 781.89, h: 535.28, stroke: "#b78cff", strokeWidth: 1.5 },
        { id: "f2", type: "rect", x: 42, y: 42, w: 757.89, h: 511.28, stroke: "#4d2a86", strokeWidth: 0.8 },
        { id: "t1", type: "text", x: 170.94, y: 118, w: 500, text: "CERTIFICATE OF COMPLETION", fontSize: 26, fontFamily: "sans", bold: true, color: "#e6d5ff", align: "center", lineHeight: 1.2 },
        { id: "t2", type: "text", x: 220.94, y: 176, w: 400, text: "This certificate is proudly presented to", fontSize: 14, fontFamily: "sans", color: "#b9a3e8", align: "center" },
        { id: "t3", type: "text", x: 120.94, y: 212, w: 600, text: "{{name}}", fontSize: 54, fontFamily: "serif", bold: true, color: "#ffffff", align: "center", lineHeight: 1.15 },
        { id: "d1", type: "rect", x: 320.94, y: 300, w: 200, h: 2, fill: "#9d5cff" },
        { id: "t4", type: "text", x: 220.94, y: 318, w: 400, text: "for successfully completing the program", fontSize: 14, fontFamily: "sans", color: "#b9a3e8", align: "center" },
        { id: "t5", type: "text", x: 170.94, y: 346, w: 500, text: "{{course}}", fontSize: 26, fontFamily: "sans", bold: true, color: "#e9ddff", align: "center", lineHeight: 1.25 },
        { id: "t6", type: "text", x: 220.94, y: 424, w: 400, text: "Issued on {{issuedAt}}", fontSize: 12, fontFamily: "sans", color: "#a48fd0", align: "center" },
        { id: "t7", type: "text", x: 220.94, y: 446, w: 400, text: "{{certId}}", fontSize: 12, fontFamily: "mono", color: "#a48fd0", align: "center" },
        { id: "t8", type: "text", x: 220.94, y: 486, w: 400, text: "{{organization}}", fontSize: 18, fontFamily: "serif", bold: true, color: "#ffffff", align: "center" },
        { id: "t9", type: "text", x: 220.94, y: 516, w: 400, text: "Valid until {{expiresAt}}", fontSize: 11, fontFamily: "sans", color: "#8f76c4", align: "center" },
        { id: "q1", type: "qr", x: 735, y: 470, w: 70, h: 70, dark: "#ffffff" },
      ],
    },
    classic: {
      name: "Classic Gold",
      orientation: "landscape",
      background: { type: "color", color: "#fbf8ef" },
      elements: [
        { id: "f1", type: "rect", x: 26, y: 26, w: 789.89, h: 543.28, stroke: "#b08d3e", strokeWidth: 3 },
        { id: "f2", type: "rect", x: 38, y: 38, w: 765.89, h: 519.28, stroke: "#dfc793", strokeWidth: 1 },
        { id: "t1", type: "text", x: 170.94, y: 108, w: 500, text: "CERTIFICATE", fontSize: 52, fontFamily: "serif", bold: true, color: "#233459", align: "center" },
        { id: "t2", type: "text", x: 220.94, y: 182, w: 400, text: "OF ACHIEVEMENT", fontSize: 18, fontFamily: "serif", bold: true, color: "#9a7b2e", align: "center" },
        { id: "t3", type: "text", x: 220.94, y: 226, w: 400, text: "This certificate is awarded to", fontSize: 13, fontFamily: "serif", color: "#6b6353", align: "center" },
        { id: "t4", type: "text", x: 120.94, y: 252, w: 600, text: "{{name}}", fontSize: 46, fontFamily: "serif", bold: true, italic: true, color: "#233459", align: "center" },
        { id: "d1", type: "rect", x: 310.94, y: 322, w: 220, h: 2, fill: "#c9a855" },
        { id: "t5", type: "text", x: 220.94, y: 338, w: 400, text: "for outstanding achievement in", fontSize: 13, fontFamily: "serif", color: "#6b6353", align: "center" },
        { id: "t6", type: "text", x: 170.94, y: 362, w: 500, text: "{{course}}", fontSize: 24, fontFamily: "sans", bold: true, color: "#2d4470", align: "center", lineHeight: 1.3 },
        { id: "t7", type: "text", x: 90, y: 470, w: 250, text: "Date: {{issuedAt}}", fontSize: 12, fontFamily: "serif", color: "#6b6353", align: "left" },
        { id: "t8", type: "text", x: 90, y: 492, w: 250, text: "Certificate ID: {{certId}}", fontSize: 11, fontFamily: "mono", color: "#8a8065", align: "left" },
        { id: "d2", type: "rect", x: 520, y: 470, w: 180, h: 1.5, fill: "#c9a855" },
        { id: "t9", type: "text", x: 470, y: 476, w: 280, text: "{{organization}}", fontSize: 14, fontFamily: "serif", bold: true, color: "#233459", align: "center" },
        { id: "t10", type: "text", x: 470, y: 496, w: 280, text: "Authorized Signature", fontSize: 11, fontFamily: "serif", italic: true, color: "#6b6353", align: "center" },
        { id: "q1", type: "qr", x: 700, y: 440, w: 80, h: 80, dark: "#233459" },
      ],
    },
    minimal: {
      name: "Minimal Violet — Portrait",
      orientation: "portrait",
      background: { type: "color", color: "#ffffff" },
      elements: [
        { id: "bar", type: "rect", x: 0, y: 0, w: 16, h: 841.89, fill: "#7700ff" },
        { id: "t0", type: "text", x: 64, y: 90, w: 300, text: "ATOM CERTS", fontSize: 13, fontFamily: "sans", bold: true, color: "#7700ff", align: "left" },
        { id: "t1", type: "text", x: 64, y: 120, w: 460, text: "Certificate of Completion", fontSize: 36, fontFamily: "serif", bold: true, color: "#17131f", align: "left", lineHeight: 1.2 },
        { id: "t2", type: "text", x: 64, y: 196, w: 300, text: "This certifies that", fontSize: 14, fontFamily: "sans", color: "#6f6880", align: "left" },
        { id: "t3", type: "text", x: 64, y: 222, w: 460, text: "{{name}}", fontSize: 40, fontFamily: "sans", bold: true, color: "#17131f", align: "left", lineHeight: 1.15 },
        { id: "t4", type: "text", x: 64, y: 286, w: 300, text: "has successfully completed", fontSize: 14, fontFamily: "sans", color: "#6f6880", align: "left" },
        { id: "t5", type: "text", x: 64, y: 312, w: 460, text: "{{course}}", fontSize: 22, fontFamily: "sans", bold: true, color: "#5e00cc", align: "left", lineHeight: 1.3 },
        { id: "t6", type: "text", x: 64, y: 366, w: 440, text: "a professional program combining hands-on practice, mentor-led reviews and a capstone project, with all assessments passed to the required standard.", fontSize: 12.5, fontFamily: "sans", color: "#6f6880", align: "left", lineHeight: 1.6 },
        { id: "d1", type: "rect", x: 64, y: 452, w: 120, h: 1.5, fill: "#7700ff" },
        { id: "t7", type: "text", x: 64, y: 478, w: 400, text: "ISSUED {{issuedAt}}", fontSize: 11, fontFamily: "sans", bold: true, color: "#17131f", align: "left" },
        { id: "t8", type: "text", x: 64, y: 498, w: 400, text: "VALID UNTIL {{expiresAt}}", fontSize: 11, fontFamily: "sans", color: "#6f6880", align: "left" },
        { id: "t9", type: "text", x: 64, y: 518, w: 400, text: "{{certId}}", fontSize: 11, fontFamily: "mono", color: "#6f6880", align: "left" },
        { id: "t10", type: "text", x: 64, y: 756, w: 300, text: "{{organization}}", fontSize: 13, fontFamily: "sans", bold: true, color: "#17131f", align: "left" },
        { id: "t11", type: "text", x: 64, y: 776, w: 320, text: "Verify authenticity at the address encoded in this QR code", fontSize: 10, fontFamily: "sans", color: "#9c93ad", align: "left", lineHeight: 1.5 },
        { id: "q1", type: "qr", x: 460, y: 700, w: 80, h: 80, dark: "#17131f" },
      ],
    },
  };
  const templates = Object.values(T).map((t) => ({ id: crypto.randomUUID(), ...t }));
  const tIns = multiRowInsert(
    "templates",
    "id, name, orientation, background, elements, created_at, updated_at",
    templates.map((t) => [t.id, t.name, t.orientation, JSON.stringify(t.background), JSON.stringify(t.elements), now, now])
  );
  await sql.unsafe(tIns.text, tIns.params as never[]);

  // ---- demo certificates (68, deterministic) ----
  const NAMES = [
    "Amelia Charlotte Reyes", "Marcus Jonathan Lee", "Priya Raghavan", "Daniel Osei",
    "Sofia Martinez-Clark", "Kenji Watanabe", "Fatima Al-Rashid", "Lucas Bennett",
    "Chidi Okonkwo", "Elena Petrova", "Noah Fitzgerald", "Ayesha Khan",
    "Gabriel Moreira", "Hannah Lindqvist", "Omar Haddad", "Isabella Romano",
    "Tomasz Kowalski", "Grace Adeyemi", "Victor Nguyen", "Maya Krishnan",
    "Jonas Weber", "Leila Amrani", "Ethan Caldwell", "Rina Takahashi",
  ];
  const COURSES = [
    "Full-Stack Web Development", "Data Analytics Fundamentals", "Cloud Engineering Bootcamp",
    "UI/UX Design Professional", "Cybersecurity Essentials", "Machine Learning Foundations",
  ];
  const emailOf = (n: string) => n.toLowerCase().replace(/[^a-z ]/g, "").split(" ").join(".") + "@example.com";
  const templateIds = templates.map((t) => t.id);
  const totalCerts = 68;

  const certRows: unknown[][] = [];
  const batchRows: unknown[][] = [];
  const auditRows: unknown[][] = [];

  for (let i = 0; i < totalCerts; i++) {
    const name = NAMES[i % NAMES.length] + (i >= NAMES.length ? ` (${Math.floor(i / NAMES.length) + 1})` : "");
    const course = COURSES[Math.floor(rnd() * COURSES.length)];
    const templateId = templateIds[Math.floor(rnd() * templateIds.length)];
    const issuedAt = now - Math.floor(rnd() * 118 * 86400000) - 86400000; // 1..119 days ago
    const roll = rnd();
    let expiresAt: number | null = null;
    if (roll < 0.34) expiresAt = null; // permanent
    else if (roll < 0.72) expiresAt = issuedAt + 365 * 86400000;
    else expiresAt = issuedAt + 90 * 86400000; // some already expired

    const isRevoked = i % 13 === 5; // ~5 revoked
    const revokedAt = isRevoked ? issuedAt + Math.floor(rnd() * 30 * 86400000) : null;
    let batchId: string | null = null;
    if (i > 0 && i % 8 === 0) {
      batchId = `batch-demo-${Math.floor(i / 8)}`;
      batchRows.push([batchId, "bulk", 8, templateId, ADMIN_EMAIL, issuedAt]);
    }
    certRows.push([
      crypto.randomUUID(), code(), name, emailOf(name), course, templateId,
      issuedAt, expiresAt, isRevoked ? "revoked" : "active",
      revokedAt, isRevoked ? "Issued in error — duplicate record" : null,
      isRevoked ? ADMIN_EMAIL : null, batchId, JSON.stringify({ demo: true }), ADMIN_EMAIL,
    ]);
    if (i % 6 === 0) auditRows.push([issuedAt, ADMIN_EMAIL, "issue_single", `${name} → ${course}`]);
    if (isRevoked) auditRows.push([revokedAt, ADMIN_EMAIL, "revoke", `${name} — Issued in error`]);
  }
  auditRows.push([now - 3600000, ADMIN_EMAIL, "login_success", "ip 10.0.0.2"]);
  auditRows.push([now - 86400000, ADMIN_EMAIL, "issue_bulk", "24 certificate(s) via CSV → Aurora Violet"]);

  const bIns = multiRowInsert("batches", "id, mode, count, template_id, created_by, created_at", batchRows);
  await sql.unsafe(bIns.text, bIns.params as never[]);
  const cIns = multiRowInsert(
    "certificates",
    "id, code, recipient_name, recipient_email, course, template_id, issued_at, expires_at, status, revoked_at, revoked_reason, revoked_by, batch_id, meta, created_by",
    certRows
  );
  await sql.unsafe(cIns.text, cIns.params as never[]);
  const aIns = multiRowInsert("audit_log", "ts, actor, action, detail", auditRows);
  await sql.unsafe(aIns.text, aIns.params as never[]);

  console.log(`[db] seeded: admin=${ADMIN_EMAIL}, templates=${templates.length}, certificates=${certRows.length}`);
}

// ---- settings / audit / misc ----

export async function getSetting(key: string): Promise<string | null> {
  const row = await q1<{ value: string }>("SELECT value FROM settings WHERE key = $1", [key]);
  return row ? row.value : null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await qRun(
    "INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [key, value]
  );
}

export async function audit(actor: string | null, action: string, detail?: string): Promise<void> {
  await qRun("INSERT INTO audit_log (ts, actor, action, detail) VALUES ($1, $2, $3, $4)", [
    Date.now(), actor, action, detail ?? null,
  ]);
}

export function newId(): string {
  return crypto.randomUUID();
}
