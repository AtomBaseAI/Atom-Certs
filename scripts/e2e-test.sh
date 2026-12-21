#!/usr/bin/env bash
# End-to-end API test suite for Atom Certs (run against http://localhost:3000)
set -u
BASE="http://localhost:3000"
JAR="/tmp/atom-cookies.txt"

# Deterministic start: fresh server (clears in-memory limiters) + unlocked admin
pkill -f "next dev" >/dev/null 2>&1; sleep 2
node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "UPDATE admins SET failed_attempts=0, lockout_until=NULL" > /dev/null
( setsid nohup npm run dev >> /home/z/my-project/server.log 2>&1 < /dev/null & )
for i in $(seq 1 30); do sleep 1; [ "$(curl -s -o /dev/null -m 2 -w '%{http_code}' http://localhost:3000/)" = "200" ] && break; done
rm -f "$JAR"
PASS=0; FAIL=0

check() { # name, expected, actual
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "PASS: $1 ($3)";
  else FAIL=$((FAIL+1)); echo "FAIL: $1 (expected $2, got $3)"; fi
}

echo "=== 1. Security: cross-site POST blocked ==="
CSRF=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" -H "Sec-Fetch-Site: cross-site" \
  -d '{"email":"x@y.com","password":"z"}')
check "cross-site login blocked (403)" 403 "$CSRF"

echo "=== 2. Auth gate: /dashboard redirects when logged out ==="
REDIR=$(curl -s -o /dev/null -w "%{http_code} %{redirect_url}" "$BASE/dashboard")
echo "  -> $REDIR"
case "$REDIR" in *"login=1"*) check "dashboard redirect contains login=1" ok ok;; *) check "dashboard redirect contains login=1" ok bad;; esac

echo "=== 3. Unauthorized API returns 401 ==="
UNAUTH=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/templates")
check "templates API without session (401)" 401 "$UNAUTH"

echo "=== 4. Login with correct credentials ==="
LOGIN=$(curl -s -c "$JAR" -w "\n%{http_code}" -X POST "$BASE/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@atomcode.dev","password":"Mr@1811321"}')
CODE=$(echo "$LOGIN" | tail -1)
check "login success (200)" 200 "$CODE"

echo "=== 5. Session check ==="
ME=$(curl -s -b "$JAR" -o /dev/null -w "%{http_code}" "$BASE/api/auth/me")
check "auth/me with cookie (200)" 200 "$ME"

echo "=== 6. Templates CRUD ==="
# Remove leftovers from previous runs so counts are deterministic
node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "DELETE FROM certificates WHERE recipient_name IN ('Test Recipient','Bulk One','Bulk Two','Bulk Three','PGBulk One','PGBulk Two') OR template_id IN (SELECT id FROM templates WHERE name LIKE 'E2E Test%')" > /dev/null
node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "DELETE FROM batches b WHERE NOT EXISTS (SELECT 1 FROM certificates c WHERE c.batch_id = b.id)" > /dev/null
node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "DELETE FROM templates WHERE name LIKE 'E2E Test%'" > /dev/null
TPLS=$(curl -s -b "$JAR" "$BASE/api/templates")
TPL_COUNT=$(echo "$TPLS" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const j=JSON.parse(d);console.log(j.templates.length)})")
check "seeded templates exist (3)" 3 "$TPL_COUNT"
TPL_ID=$(echo "$TPLS" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).templates[0].id)})")
echo "  using template: $TPL_ID"

NEW_TPL=$(curl -s -b "$JAR" -w "\n%{http_code}" -X POST "$BASE/api/templates" -H "Content-Type: application/json" \
  -d '{"name":"E2E Test","orientation":"portrait","background":{"type":"color","color":"#ffffff"},"elements":[{"id":"a1","type":"text","x":100,"y":200,"w":300,"text":"{{name}}","fontSize":30,"fontFamily":"serif","bold":true,"color":"#111111","align":"center"}]}')
NEW_CODE=$(echo "$NEW_TPL" | tail -1)
check "template create (201)" 201 "$NEW_CODE"
NEW_TPL_ID=$(echo "$NEW_TPL" | head -1 | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).template.id)})")

BAD_TPL=$(curl -s -o /dev/null -w "%{http_code}" -b "$JAR" -X POST "$BASE/api/templates" -H "Content-Type: application/json" \
  -d '{"name":"","orientation":"diagonal","background":{"type":"color","color":"#fff"},"elements":[]}')
check "template validation rejects bad input (400)" 400 "$BAD_TPL"

UPD=$(curl -s -o /dev/null -w "%{http_code}" -b "$JAR" -X PUT "$BASE/api/templates/$NEW_TPL_ID" -H "Content-Type: application/json" \
  -d '{"name":"E2E Test v2","orientation":"portrait","background":{"type":"gradient","gradient":{"angle":90,"stops":[{"color":"#150b2e","pos":0},{"color":"#7700ff","pos":100}]}},"elements":[]}')
check "template update (200)" 200 "$UPD"

echo "=== 7. Issue single certificate ==="
CERT=$(curl -s -b "$JAR" -w "\n%{http_code}" -X POST "$BASE/api/certificates" -H "Content-Type: application/json" \
  -d "{\"templateId\":\"$TPL_ID\",\"recipientName\":\"Test Recipient\",\"recipientEmail\":\"test@example.com\",\"course\":\"E2E Testing 101\",\"expiresAt\":null}")
CERT_CODE=$(echo "$CERT" | tail -1)
check "single issue (201)" 201 "$CERT_CODE"
CERT_ID=$(echo "$CERT" | head -1 | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).cert.id)})")
CERT_CODE_ID=$(echo "$CERT" | head -1 | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).cert.code)})")
echo "  issued: $CERT_CODE_ID"

echo "=== 8. Public verification ==="
VERIFY=$(curl -s -X POST "$BASE/api/verify" -H "Content-Type: application/json" -d "{\"code\":\"$CERT_CODE_ID\"}")
VSTATUS=$(echo "$VERIFY" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).status)})")
check "verify new cert = valid" valid "$VSTATUS"
NOTFOUND=$(curl -s -X POST "$BASE/api/verify" -H "Content-Type: application/json" -d '{"code":"ATOM-ZZZZ-ZZZZ-ZZZZ"}')
NF=$(echo "$NOTFOUND" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).found)})")
check "unknown cert not found" false "$NF"

echo "=== 9. PDF generation ==="
PDF=$(curl -s -b "$JAR" "$BASE/api/certificates/$CERT_ID/pdf?dl=1")
PDF_HEAD=$(printf '%s' "$PDF" | head -c 5)
PDF_SIZE=$(printf '%s' "$PDF" | wc -c)
if [ "$PDF_HEAD" = "%PDF-" ]; then check "PDF magic bytes + size $PDF_SIZE bytes" ok ok; else check "PDF magic bytes" ok "bad:$PDF_HEAD"; fi

echo "=== 10. Bulk issue via API ==="
BULK=$(curl -s -b "$JAR" -w "\n%{http_code}" -X POST "$BASE/api/certificates/bulk" -H "Content-Type: application/json" \
  -d "{\"templateId\":\"$TPL_ID\",\"rows\":[{\"name\":\"Bulk One\"},{\"name\":\"Bulk Two\",\"email\":\"b2@x.com\"},{\"name\":\"Bulk Three\",\"course\":\"CSV Course\",\"expiresAt\":$(($(date +%s)*1000 + 86400000*90))}]}")
BULK_CODE=$(echo "$BULK" | tail -1)
check "bulk issue (201)" 201 "$BULK_CODE"
CREATED=$(echo "$BULK" | head -1 | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).created.length)})")
check "bulk created 3" 3 "$CREATED"
IDS_JSON=$(echo "$BULK" | head -1 | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.stringify(JSON.parse(d).created.map(c=>c.id)))})")

echo "=== 11. ZIP download ==="
ZIP=$(curl -s -b "$JAR" -X POST "$BASE/api/certificates/zip" -H "Content-Type: application/json" -d "{\"ids\":$IDS_JSON}")
ZIP_HEAD=$(printf '%s' "$ZIP" | head -c 2)
ZIP_N=$(printf '%s' "$ZIP" | wc -c)
if [ "$ZIP_HEAD" = "PK" ]; then check "ZIP magic bytes + $ZIP_N bytes" ok ok; else check "ZIP magic bytes" ok "bad:$ZIP_HEAD"; fi

echo "=== 12. Revoke / restore ==="
REV=$(curl -s -o /dev/null -w "%{http_code}" -b "$JAR" -X POST "$BASE/api/certificates/$CERT_ID/revoke" -H "Content-Type: application/json" -d '{"reason":"E2E revocation test"}')
check "revoke (200)" 200 "$REV"
VREV=$(curl -s -X POST "$BASE/api/verify" -H "Content-Type: application/json" -d "{\"code\":\"$CERT_CODE_ID\"}" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).status)})")
check "verify revoked = revoked" revoked "$VREV"
RESTORE=$(curl -s -o /dev/null -w "%{http_code}" -b "$JAR" -X POST "$BASE/api/certificates/$CERT_ID/restore")
check "restore (200)" 200 "$RESTORE"

echo "=== 13. Certificates list + filters ==="
LIST=$(curl -s -b "$JAR" "$BASE/api/certificates?status=valid&pageSize=10")
LIST_TOTAL=$(echo "$LIST" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).total>0?'yes':'no')})")
check "list returns rows" yes "$LIST_TOTAL"
SEARCH=$(curl -s -b "$JAR" "$BASE/api/certificates?query=Bulk")
ST=$(echo "$SEARCH" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{console.log(JSON.parse(d).total>=3?'yes':'no')})")
check "search finds bulk certs" yes "$ST"

echo "=== 14. Stats ==="
STATS=$(curl -s -b "$JAR" "$BASE/api/stats?days=30")
S_TOTAL=$(echo "$STATS" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const j=JSON.parse(d);console.log(j.totals.total>0 && j.dailySeries.length>0?'yes':'no')})")
check "stats totals + daily series" yes "$S_TOTAL"

echo "=== 15. Settings ==="
SETG=$(curl -s -o /dev/null -w "%{http_code}" -b "$JAR" -X PUT "$BASE/api/settings" -H "Content-Type: application/json" -d '{"organizationName":"Atom Code Academy"}')
check "settings update (200)" 200 "$SETG"

echo "=== 16. QR endpoint ==="
QR=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/qr?d=https%3A%2F%2Fexample.com%2F%3Fid%3DTEST&dark=%23111111")
check "qr png (200)" 200 "$QR"

# Fresh limiter state: restart dev server so lockout path is exercised in isolation
pkill -f "next dev" >/dev/null 2>&1; sleep 2
( setsid nohup npm run dev >> /home/z/my-project/server.log 2>&1 < /dev/null & )
for i in $(seq 1 30); do sleep 1; [ "$(curl -s -o /dev/null -m 2 -w '%{http_code}' http://localhost:3000/)" = "200" ] && break; done
echo "=== 17. Brute force protection ==="
for i in 1 2 3 4 5 6 7; do
  curl -s -o /dev/null -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
    -d '{"email":"superadmin@atomcode.dev","password":"WrongPass1"}'
done
# 8th consecutive failure crosses LOCKOUT_THRESHOLD=8 -> account locks (423)
C8=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"superadmin@atomcode.dev","password":"WrongPass1"}')
check "8th bad login locks account (423)" 423 "$C8"
LOCKED=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"superadmin@atomcode.dev","password":"Mr@1811321"}')
check "locked account denied (429)" 429 "$LOCKED"
LIMITED=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"superadmin@atomcode.dev","password":"Mr@1811321"}')
check "IP rate limit kicks in (429)" 429 "$LIMITED"

echo "=== 18. Lockout persisted in DB (audit + failed_attempts) ==="
LOCK_DB=$(A=$(node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "SELECT lockout_until::text AS l FROM admins LIMIT 1" | grep -o '"l": "[0-9]*"' | grep -o '[0-9]*'); F=$(node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "SELECT COUNT(*)::int AS n FROM audit_log WHERE action='login_failed'" | grep -o '"n": [0-9]*' | grep -o '[0-9]*'); R=$(node /home/z/my-project/atom-certs/scripts/pg-exec.mjs "SELECT COUNT(*)::int AS n FROM audit_log WHERE action='revoke'" | grep -o '"n": [0-9]*' | grep -o '[0-9]*'); [ -n "$A" ] && [ "$A" -gt $(date +%s000 | cut -c1-13) ] 2>/dev/null && [ "$F" -gt 0 ] && [ "$R" -gt 0 ] && echo yes || echo no)
check "lockout + audit trail persisted" yes "$LOCK_DB"

echo ""
echo "================================"
echo "PASS=$PASS FAIL=$FAIL"
