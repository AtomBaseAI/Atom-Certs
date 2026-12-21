#!/usr/bin/env bash
# In-sandbox watchdog for the Atom Certs dev server.
# Checks every 30s; calls keepalive.sh to restart if port 3000 stops answering.
# Logs actions to /home/z/my-project/watchdog.log.
LOG=/home/z/my-project/watchdog.log
echo "[$(date '+%F %T')] watchdog started" >> "$LOG"
while true; do
  if ! curl -s -o /dev/null -m 5 http://localhost:3000/; then
    echo "[$(date '+%F %T')] server down — restarting" >> "$LOG"
    OUT=$(bash /home/z/my-project/scripts/keepalive.sh 2>&1)
    echo "[$(date '+%F %T')] keepalive: $OUT" >> "$LOG"
  fi
  sleep 30
done
