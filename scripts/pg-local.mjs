// Local Postgres supervisor for Atom Certs (used when the sandbox network
// blocks egress to Neon). Runs a real Postgres 17 cluster from the
// `embedded-postgres` npm package (ESM-only, no root required).
//
//   node pg-local.mjs         -> start if not ready, then stay alive
//                                (postgres is shut down when this process exits,
//                                 so the watchdog keeps this process supervised)
//
// Data dir: /home/z/my-project/pg-local/data   Port: 5433 (127.0.0.1)

import fs from "node:fs";
import net from "node:net";
import EmbeddedPostgres from "/home/z/my-project/pg-local/node_modules/embedded-postgres/dist/index.js";

const DATA_DIR = "/home/z/my-project/pg-local/data";
const PORT = 5433;
const DB_NAME = "temp_certs";
const LOG = "/tmp/atom-pg.log";

function log(msg) {
  fs.appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`);
}

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1");
    s.setTimeout(1500);
    s.on("connect", () => { s.destroy(); resolve(true); });
    s.on("timeout", () => { s.destroy(); resolve(false); });
    s.on("error", () => resolve(false));
  });
}

async function main() {
  if (await portOpen(PORT)) {
    log("postgres already running on " + PORT);
    return; // nothing to do (this run won't hold the server; the other owner does)
  }

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: true,
    authMethod: "scram-sha-256",
  });

  if (!fs.existsSync(DATA_DIR + "/PG_VERSION")) {
    log("initialising new cluster at " + DATA_DIR);
    await pg.initialise();
  }

  log("starting postgres on port " + PORT);
  await pg.start();

  try {
    await pg.createDatabase(DB_NAME);
    log("created database " + DB_NAME);
  } catch (e) {
    if (!/already exists/i.test(String(e))) {
      log("createDatabase warning: " + e);
    }
  }

  log("postgres ready — staying alive");
  const keepAlive = setInterval(() => {}, 1 << 30);

  const shutdown = async (sig) => {
    log(`received ${sig}, stopping postgres`);
    clearInterval(keepAlive);
    try { await pg.stop(); } catch (e) { log("stop error: " + e); }
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((e) => {
  log("FATAL " + (e && e.stack ? e.stack : e));
  process.exit(1);
});
