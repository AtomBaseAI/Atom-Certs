#!/bin/bash
# Atom Certs watchdog: keeps the whole stack alive on :3000.
#
# 1. DB selection: probes Neon (:5432). If reachable -> use the Neon URL
#    (user-provided). If the sandbox blocks egress to Neon -> automatically
#    switches .env.local to the local embedded Postgres and starts it, so the
#    app keeps working. Switches back to Neon when egress returns.
# 2. App supervision: probes :3000 every 10s; restarts `next dev` when down.
# 3. Env repair: regenerates .env.local if a sandbox recycle wipes it.
#
# Logs: /tmp/atom-dev.log (server), /tmp/atom-pg.log (db), /tmp/atom-watchdog.log.

APP=/home/z/my-project/atom-certs
ENVF=$APP/.env.local
LOG=/tmp/atom-dev.log
WDLOG=/tmp/atom-watchdog.log
RUNNER=/home/z/my-project/scripts/pg-local.mjs

NEON_HOST="ep-dry-tree-a1aftbgw-pooler.ap-southeast-1.aws.neon.tech"
NEON_URL="postgresql://atomcode_owner:T7nvjEp3QVGZ@ep-dry-tree-a1aftbgw-pooler.ap-southeast-1.aws.neon.tech/temp-certs?sslmode=require&channel_binding=require"
LOCAL_URL="postgresql://postgres:postgres@127.0.0.1:5433/temp_certs"

port_open() { # port_open <port> [host]
  node -e "const s=require('net').connect($1,'$2'||'127.0.0.1');s.setTimeout(1500);s.on('connect',()=>{s.destroy();process.exit(0)});s.on('timeout',()=>{s.destroy();process.exit(1)});s.on('error',()=>process.exit(1))" 2>/dev/null
}

neon_ok() { port_open 5432 "$NEON_HOST"; }

current_url() { grep '^DATABASE_URL=' "$ENVF" 2>/dev/null | head -1 | cut -d= -f2-; }
current_secret() { grep '^SESSION_SECRET=' "$ENVF" 2>/dev/null | head -1 | cut -d= -f2-; }

write_env() { # write_env <url>  (preserves or mints SESSION_SECRET)
  local url="$1"
  local secret
  secret=$(current_secret)
  if [ ${#secret} -lt 32 ]; then
    secret=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  fi
  cat > "$ENVF" <<EOF2
APP_NAME=Atom Certs
# Primary: Neon Postgres (per user, 2026-12-20)
DATABASE_URL=$url
# Fallback when sandbox blocks Neon egress: local embedded postgres (scripts/pg-local.mjs)
# DATABASE_URL=$LOCAL_URL
SESSION_SECRET=$secret
EOF2
}

ensure_env() { # ensure_env <desired-url> <mode>
  local desired="$1" mode="$2"
  local cur
  cur=$(current_url)
  if [ ! -f "$ENVF" ] || [ "$cur" != "$desired" ]; then
    echo "$(date '+%F %T') DB mode -> $mode (rewriting DATABASE_URL)" >> "$WDLOG"
    write_env "$desired"
    # restart the app so it picks up the new env
    pkill -f "next[- ]dev" 2>/dev/null
    return
  fi
  # env exists with the right URL; repair only if the secret is broken/missing
  if ! grep -q "SESSION_SECRET=.\{32,\}" "$ENVF"; then
    echo "$(date '+%F %T') repairing .env.local (weak/missing SESSION_SECRET)" >> "$WDLOG"
    write_env "$desired"
  fi
}

mkdir -p "$APP"
cd "$APP" || exit 1

while true; do
  # ---- DB selection ----
  if neon_ok; then
    DESIRED_URL="$NEON_URL"; MODE="neon"
  else
    DESIRED_URL="$LOCAL_URL"; MODE="local"
  fi
  ensure_env "$DESIRED_URL" "$MODE"

  # ---- local postgres supervision (only used when Neon is blocked) ----
  if [ "$MODE" = "local" ]; then
    if ! port_open 5433; then
      echo "$(date '+%F %T') postgres down — launching pg-local runner" >> "$WDLOG"
      nohup setsid node "$RUNNER" >> /tmp/atom-pg.log 2>&1 &
      for i in 1 2 3 4 5 6; do
        port_open 5433 && break
        sleep 2
      done
    fi
  fi

  # ---- app supervision ----
  if ! port_open 3000; then
    echo "$(date '+%F %T') server down — restarting" >> "$WDLOG"
    pkill -f "next[- ]dev" 2>/dev/null
    sleep 2
    nohup npm run dev >> "$LOG" 2>&1 &
  fi

  sleep 10
done
