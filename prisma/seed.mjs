// Prisma seed — production-safe, idempotent.
// Seeds: super admin, organization setting, and ALL 13 certificate templates.
// Demo certificates are NOT seeded here (dev-only via src/lib/db.ts boot seed).
//
// Usage: npm run db:seed   (reads DATABASE_URL from .env, runs via prisma db seed)
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import postgres from "postgres";
import { fileURLToPath } from "node:url";

// prisma db seed runs with cwd = prisma/; resolve app paths absolutely
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATES_JSON = process.env.SEED_TEMPLATES_JSON ?? path.join(APP, "src", "lib", "seed-templates.json");

// Admin bootstrap: override via env for real production deployments
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "superadmin@atomcode.dev";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "Mr@1811321";

// DATABASE_URL: prisma db seed loads .env (prisma's dotenv) into process.env
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Run via `npm run db:seed` or export it.");
  process.exit(1);
}

const databaseUrl = new URL(url);
const sslMode = databaseUrl.searchParams.get("sslmode");
const requiresSsl = sslMode === "require" || sslMode === "verify-full" || sslMode === "verify-ca";
const sql = postgres(url, {
  prepare: false,
  ssl: requiresSsl ? "require" : false,
  max: 1,
  connect_timeout: 15,
});

const templates = JSON.parse(fs.readFileSync(TEMPLATES_JSON, "utf8"));
if (!Array.isArray(templates) || templates.length === 0) {
  console.error(`No templates found in ${TEMPLATES_JSON}`);
  process.exit(1);
}

const now = Date.now();
let inserted = 0, updated = 0, unchanged = 0;

// ---- admin (upsert by lower(email)) ----
const existingAdmin = await sql`SELECT id FROM admins WHERE lower(email) = ${ADMIN_EMAIL.toLowerCase()}`;
if (existingAdmin.length === 0) {
  await sql`INSERT INTO admins (id, email, password_hash, name, failed_attempts, created_at, updated_at)
    VALUES (${crypto.randomUUID()}, ${ADMIN_EMAIL}, ${bcrypt.hashSync(ADMIN_PASSWORD, 10)}, ${"Super Admin"}, 0, ${now}, ${now})`;
  console.log(`admin: created ${ADMIN_EMAIL}`);
} else {
  console.log(`admin: exists (${ADMIN_EMAIL})`);
}

// ---- settings ----
await sql`INSERT INTO settings (key, value) VALUES (${"organization_name"}, ${"Atom Code Academy"})
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
console.log("settings: organization_name upserted");

// ---- templates (upsert by name) ----
for (const t of templates) {
  const rows = await sql`SELECT id, background, elements FROM templates WHERE name = ${t.name}`;
  if (rows.length === 0) {
    await sql`INSERT INTO templates (id, name, orientation, background, elements, created_at, updated_at)
      VALUES (${crypto.randomUUID()}, ${t.name}, ${t.orientation}, ${JSON.stringify(t.background)}, ${JSON.stringify(t.elements)}, ${now}, ${now})`;
    inserted++;
  } else {
    const row = rows[0];
    const bg = JSON.stringify(t.background), els = JSON.stringify(t.elements);
    if (row.background !== bg || row.elements !== els) {
      await sql`UPDATE templates SET orientation = ${t.orientation}, background = ${bg}, elements = ${els}, updated_at = ${now}
        WHERE id = ${row.id}`;
      updated++;
    } else {
      unchanged++;
    }
  }
}
console.log(`templates: ${templates.length} total — ${inserted} inserted, ${updated} updated, ${unchanged} unchanged`);

// ---- summary ----
const [counts] = await sql`SELECT
  (SELECT count(*)::int FROM admins) AS admins,
  (SELECT count(*)::int FROM templates) AS templates,
  (SELECT count(*)::int FROM certificates) AS certificates`;
console.log(`database now: admins=${counts.admins}, templates=${counts.templates}, certificates=${counts.certificates}`);

await sql.end({ timeout: 5 });
