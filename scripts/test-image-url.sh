#!/bin/bash
# E2E test: image-by-URL feature (schema accept, PDF export with remote image)
set -e
B=http://localhost:3000
J=/tmp/atom-e2e
mkdir -p $J

# 1. login
curl -s -c $J/c.txt -X POST $B/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"superadmin@atomcode.dev","password":"Mr@1811321"}' -o $J/login.json -w 'login: %{http_code}\n'

# 2. create template with remote background image + remote logo element
cat > $J/tpl.json <<'EOF'
{
  "name": "E2E URL-image test",
  "orientation": "landscape",
  "background": { "type": "image", "image": "https://picsum.photos/seed/atombg/900/640.jpg" },
  "elements": [
    { "id": "el-e2e-logo", "type": "image", "x": 40, "y": 40, "w": 120, "h": 60, "src": "https://picsum.photos/seed/atomlogo/240/120.jpg" },
    { "id": "el-e2e-title", "type": "text", "x": 120, "y": 160, "w": 600, "text": "Certificate of Testing", "fontSize": 34, "fontFamily": "serif", "bold": true, "color": "#17131f", "align": "center" },
    { "id": "el-e2e-name", "type": "text", "x": 120, "y": 260, "w": 600, "text": "{{name}}", "fontSize": 28, "bold": true, "color": "#5e00cc", "align": "center" }
  ]
}
EOF
curl -s -b $J/c.txt -X POST $B/api/templates -H 'Content-Type: application/json' \
  -d @$J/tpl.json -o $J/tpl-res.json -w 'template with URL images: %{http_code}\n'
TID=$(python3 -c "import json;print(json.load(open('$J/tpl-res.json'))['template']['id'])")
echo "template id: $TID"

# 3. reject check: non-https URL must be refused
sed 's|https://picsum|http://picsum|' $J/tpl.json > $J/tpl-bad.json
curl -s -b $J/c.txt -X POST $B/api/templates -H 'Content-Type: application/json' \
  -d @$J/tpl-bad.json -o $J/tpl-bad-res.json -w 'http:// (should be 400): %{http_code}\n'

# 4. issue a certificate on it
curl -s -b $J/c.txt -X POST $B/api/certificates -H 'Content-Type: application/json' \
  -d "{\"templateId\":\"$TID\",\"recipientName\":\"URL Image Tester\",\"course\":\"E2E Validation\"}" \
  -o $J/cert-res.json -w 'issue cert: %{http_code}\n'
CID=$(python3 -c "import json;print(json.load(open('$J/cert-res.json'))['cert']['id'])")
echo "cert id: $CID"

# 5. PDF export with remote images
curl -s -b $J/c.txt $B/api/certificates/$CID/pdf -o $J/out.pdf -w 'pdf: %{http_code}\n'
head -c 8 $J/out.pdf | grep -q "%PDF" && echo "PDF magic: OK" || echo "PDF magic: MISSING"
echo "PDF size: $(wc -c < $J/out.pdf) bytes"

# 6. cleanup
curl -s -b $J/c.txt -X DELETE $B/api/certificates/$CID -o /dev/null -w 'delete cert: %{http_code}\n'
curl -s -b $J/c.txt -X DELETE $B/api/templates/$TID -o /dev/null -w 'delete template: %{http_code}\n'
