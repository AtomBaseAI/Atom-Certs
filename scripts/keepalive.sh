#!/usr/bin/env bash
# Atom Certs dev-server keepalive.
# If the app on port 3000 is not responding, (re)start it detached so it
# survives this shell. Prints "already running", "restarted", or "FAILED".
APP=/home/z/my-project/atom-certs
LOG=/home/z/my-project/server.log

if curl -s -o /dev/null -m 5 http://localhost:3000/; then
  echo "already running"
  exit 0
fi

# Clear any half-dead process that may hold the port, then start detached.
pkill -f "next dev" 2>/dev/null
sleep 1
cd "$APP" || { echo "FAILED: missing $APP"; exit 1; }
setsid nohup npm run dev >> "$LOG" 2>&1 < /dev/null &

# Wait up to 45s for readiness.
for i in $(seq 1 45); do
  sleep 1
  if [ "$(curl -s -o /dev/null -m 3 -w '%{http_code}' http://localhost:3000/)" = "200" ]; then
    echo "restarted after ${i}s"
    exit 0
  fi
done

echo "FAILED to start — check $LOG"
exit 1
