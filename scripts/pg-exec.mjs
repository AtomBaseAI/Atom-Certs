// Small PG utility for ops/tests: run one SQL statement, print rows as JSON.
// Usage: node scripts/pg-exec.mjs "SELECT ..."   (reads DATABASE_URL from .env.local)
import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const line of fs.readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

const sql = postgres(process.env.DATABASE_URL, { prepare: false, ssl: "require", max: 1 });
try {
  const rows = await sql.unsafe(process.argv[2]);
  console.log(JSON.stringify(rows, null, 1));
} finally {
  await sql.end();
}
