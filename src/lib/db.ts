import "server-only";
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import seedTemplatesJson from "./seed-templates.json";

const databaseUrl = process.env.DATABASE_URL ?? "";
const sslMode = databaseUrl ? new URL(databaseUrl).searchParams.get("sslmode") : null;
const ssl =
  sslMode === "require" ||
  sslMode === "allow" ||
  sslMode === "prefer" ||
  sslMode === "verify-full"
    ? sslMode
    : false;

/**
 * Postgres client. `prepare: false` uses unnamed statements, required behind
 * PgBouncer. SSL is enabled only when requested by the connection URL.
 */
export const sql = postgres(databaseUrl, {
  prepare: false,
  ssl,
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

  // ---- all 13 certificate templates (shared canonical seed data) ----
  // src/lib/seed-templates.json is the single source of truth; prisma/seed.mjs
  // (npm run db:seed) upserts the same set for production deployments.
  const templates = (seedTemplatesJson as { name: string; orientation: string; background: unknown; elements: unknown[] }[]).map((t) => ({
    id: crypto.randomUUID(),
    ...t,
  }));
  const tIns = multiRowInsert(
    "templates",
    "id, name, orientation, background, elements, created_at, updated_at",
    templates.map((t) => [t.id, t.name, t.orientation, JSON.stringify(t.background), JSON.stringify(t.elements), now, now])
  );
  await sql.unsafe(tIns.text, tIns.params as never[]);

  // ---- demo certificates (68, deterministic) — DEV ONLY ----
  // Production deployments start with a clean slate; set DEMO_SEED=1 to force them.
  const demo = process.env.NODE_ENV !== "production" || process.env.DEMO_SEED === "1";
  if (!demo) {
    await sql`INSERT INTO audit_log (ts, actor, action, detail) VALUES (${now}, ${ADMIN_EMAIL}, ${"seed"}, ${"initial seed: admin + settings + 13 templates"})`;
    console.log(`[db] seeded (production): admin=${ADMIN_EMAIL}, templates=${templates.length}, certificates=0`);
    return;
  }

  {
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
