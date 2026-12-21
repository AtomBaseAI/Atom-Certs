// Seeds 10 unique certificate templates via the app API (uses the same
// validation as the UI). Run: node scripts/seed-templates.mjs
const BASE = "http://localhost:3000";

// ---------- layout builders (A4 pt space) ----------
const LW = 841.89, LH = 595.28; // landscape
const PW = 595.28, PH = 841.89; // portrait

const border = (W, H, color, sw = 2, inset = 24) => ({
  id: elId(), type: "rect", x: inset, y: inset, w: W - inset * 2, h: H - inset * 2,
  fill: "none", stroke: color, strokeWidth: sw,
});
const text = (o) => ({ id: elId(), type: "text", align: "center", lineHeight: 1.25, fontFamily: "sans", ...o });

function centeredLandscape(o) {
  const W = LW, H = LH;
  return [
    border(W, H, o.accent, 2),
    border(W, H, o.accentSoft, 1, 32),
    text({ x: 120, y: 84, w: W - 240, text: o.org.toUpperCase(), fontSize: 13, bold: true, color: o.accent, fontFamily: "verdana" }),
    text({ x: 120, y: 126, w: W - 240, text: o.title, fontSize: 44, fontFamily: o.titleFont, bold: true, color: o.titleColor }),
    text({ x: 170, y: 214, w: W - 340, text: "This certificate is proudly presented to", fontSize: 14, color: o.muted }),
    text({ x: 120, y: 244, w: W - 240, text: "{{name}}", fontSize: 50, fontFamily: o.nameFont, bold: true, color: o.nameColor }),
    { id: elId(), type: "rect", x: W / 2 - 100, y: 330, w: 200, h: 2, fill: o.accent },
    text({ x: 170, y: 348, w: W - 340, text: "{{course}}", fontSize: 19, bold: true, fontFamily: o.courseFont || "trebuchet", color: o.courseColor ?? o.titleColor }),
    text({ x: 190, y: 390, w: W - 380, text: o.body, fontSize: 13, color: o.muted, lineHeight: 1.5 }),
    text({ x: 180, y: H - 148, w: W - 360, text: "Issued on {{issuedAt}}  ·  Certificate ID {{certId}}", fontSize: 11, color: o.muted }),
    text({ x: 180, y: H - 122, w: W - 360, text: "Valid until {{expiresAt}}", fontSize: 10, color: o.muted, fontFamily: "tahoma" }),
    text({ x: 64, y: H - 92, w: 260, text: "{{organization}}", fontSize: 13, bold: true, align: "left", color: o.titleColor, fontFamily: o.titleFont }),
    { id: elId(), type: "qr", x: W - 130, y: H - 150, w: 86, h: 86, dark: o.qrDark ?? o.accent },
  ];
}

function gradientLandscape(o) {
  const W = LW, H = LH;
  return [
    text({ x: 120, y: 78, w: W - 240, text: o.org.toUpperCase(), fontSize: 13, bold: true, color: o.accent, fontFamily: "verdana" }),
    text({ x: 120, y: 118, w: W - 240, text: o.title, fontSize: 46, fontFamily: o.titleFont, bold: true, color: o.titleColor }),
    text({ x: 170, y: 208, w: W - 340, text: "This certificate is proudly presented to", fontSize: 14, color: o.muted }),
    text({ x: 120, y: 236, w: W - 240, text: "{{name}}", fontSize: 52, fontFamily: o.nameFont, bold: true, color: o.nameColor }),
    { id: elId(), type: "rect", x: W / 2 - 90, y: 322, w: 180, h: 2, fill: o.accent },
    text({ x: 170, y: 340, w: W - 340, text: "{{course}}", fontSize: 19, bold: true, color: o.courseColor ?? o.titleColor, fontFamily: "trebuchet" }),
    text({ x: 190, y: 382, w: W - 380, text: o.body, fontSize: 13, color: o.muted, lineHeight: 1.5 }),
    text({ x: 180, y: H - 140, w: W - 360, text: "Issued on {{issuedAt}}  ·  Certificate ID {{certId}}", fontSize: 11, color: o.muted }),
    text({ x: 64, y: H - 90, w: 260, text: "{{organization}}", fontSize: 13, bold: true, align: "left", color: o.titleColor, fontFamily: o.titleFont }),
    { id: elId(), type: "qr", x: W - 126, y: H - 144, w: 84, h: 84, dark: o.qrDark ?? "#111111" },
  ];
}

function bandedPortrait(o) {
  const W = PW, H = PH;
  return [
    { id: elId(), type: "rect", x: 0, y: 0, w: 132, h: H, fill: o.band },
    { id: elId(), type: "rect", x: 132, y: 24, w: W - 132 - 24, h: H - 48, fill: "none", stroke: o.accentSoft, strokeWidth: 1.5 },
    text({ x: 12, y: 64, w: 108, text: "ATOM CODE ACADEMY", fontSize: 15, bold: true, color: o.bandText, fontFamily: "verdana", lineHeight: 1.4 }),
    { id: elId(), type: "rect", x: 20, y: 120, w: 92, h: 2, fill: o.bandText },
    text({ x: 176, y: 96, w: W - 200, text: o.title, fontSize: 36, fontFamily: o.titleFont, bold: true, color: o.titleColor }),
    text({ x: 200, y: 196, w: W - 250, text: "presented with pride to", fontSize: 13, color: o.muted }),
    text({ x: 170, y: 228, w: W - 220, text: "{{name}}", fontSize: 42, fontFamily: o.nameFont, bold: true, color: o.nameColor }),
    { id: elId(), type: "rect", x: W / 2 - 80, y: 310, w: 160, h: 2, fill: o.accent },
    text({ x: 180, y: 332, w: W - 240, text: "{{course}}", fontSize: 17, bold: true, color: o.courseColor ?? o.titleColor, fontFamily: "trebuchet" }),
    text({ x: 190, y: 380, w: W - 260, text: o.body, fontSize: 12.5, color: o.muted, lineHeight: 1.55 }),
    text({ x: 180, y: H - 170, w: W - 240, text: "Issued on {{issuedAt}}  ·  {{certId}}", fontSize: 11, color: o.muted }),
    text({ x: 180, y: H - 146, w: W - 240, text: "Valid until {{expiresAt}}", fontSize: 10, color: o.muted, fontFamily: "tahoma" }),
    text({ x: 180, y: H - 108, w: W - 240, text: "{{organization}}", fontSize: 13, bold: true, align: "left", color: o.titleColor, fontFamily: o.titleFont }),
    { id: elId(), type: "qr", x: W - 132, y: H - 168, w: 84, h: 84, dark: o.qrDark ?? o.band },
  ];
}

function centeredPortrait(o) {
  const W = PW, H = PH;
  return [
    border(W, H, o.accent, 2),
    border(W, H, o.accentSoft, 1, 34),
    text({ x: 100, y: 110, w: W - 200, text: o.org.toUpperCase(), fontSize: 13, bold: true, color: o.accent, fontFamily: "verdana" }),
    text({ x: 100, y: 156, w: W - 200, text: o.title, fontSize: 40, fontFamily: o.titleFont, bold: true, color: o.titleColor, lineHeight: 1.2 }),
    text({ x: 130, y: 268, w: W - 260, text: "This certificate is proudly presented to", fontSize: 14, color: o.muted }),
    text({ x: 90, y: 300, w: W - 180, text: "{{name}}", fontSize: 46, fontFamily: o.nameFont, bold: true, color: o.nameColor }),
    { id: elId(), type: "rect", x: W / 2 - 90, y: 402, w: 180, h: 2, fill: o.accent },
    text({ x: 130, y: 424, w: W - 260, text: "{{course}}", fontSize: 18, bold: true, color: o.courseColor ?? o.titleColor, fontFamily: "trebuchet" }),
    text({ x: 150, y: 470, w: W - 300, text: o.body, fontSize: 12.5, color: o.muted, lineHeight: 1.55 }),
    text({ x: 120, y: H - 160, w: W - 240, text: "Issued on {{issuedAt}}  ·  Certificate ID {{certId}}", fontSize: 11, color: o.muted }),
    text({ x: 120, y: H - 134, w: W - 240, text: "Valid until {{expiresAt}}", fontSize: 10, color: o.muted, fontFamily: "tahoma" }),
    text({ x: 100, y: H - 92, w: 260, text: "{{organization}}", fontSize: 13, bold: true, align: "left", color: o.titleColor, fontFamily: o.titleFont }),
    { id: elId(), type: "qr", x: W - 122, y: H - 168, w: 80, h: 80, dark: o.qrDark ?? o.accent },
  ];
}

function elId() {
  return "el-" + Math.random().toString(36).slice(2, 10);
}

const BODY = "for successfully completing the program and demonstrating outstanding dedication to professional growth and lifelong learning.";

// ---------- the 10 designs ----------
const TEMPLATES = [
  {
    name: "Emerald Prestige",
    orientation: "landscape",
    background: { type: "color", color: "#0d3b2e" },
    elements: centeredLandscape({
      org: "Atom Code Academy", title: "Certificate of Excellence", titleFont: "garamond", titleColor: "#f5efdf",
      nameFont: "palatino", nameColor: "#ffd977", accent: "#c9a855", accentSoft: "#c9a85566",
      courseColor: "#ffd977", muted: "#bfd8cd", body: BODY, qrDark: "#ffd977",
    }),
  },
  {
    name: "Sapphire Column",
    orientation: "portrait",
    background: { type: "color", color: "#ffffff" },
    elements: bandedPortrait({
      org: "Atom Code Academy", title: "Certificate of Completion", titleFont: "georgia", titleColor: "#1b2a52",
      nameFont: "garamond", nameColor: "#7700ff", band: "#1b2a52", bandText: "#ffffff", accent: "#2f5fd0",
      accentSoft: "#1b2a5233", muted: "#6f7788", body: BODY, qrDark: "#1b2a52",
    }),
  },
  {
    name: "Sunset Horizon",
    orientation: "landscape",
    background: { type: "gradient", gradient: { angle: 135, stops: [{ color: "#ff8a5c", pos: 0 }, { color: "#d6336c", pos: 100 }] } },
    elements: gradientLandscape({
      org: "Atom Code Academy", title: "Certificate of Achievement", titleFont: "palatino", titleColor: "#fff8f0",
      nameFont: "script", nameColor: "#ffffff", accent: "#ffd977", muted: "#ffe3d0",
      body: BODY, qrDark: "#7a1030",
    }),
  },
  {
    name: "Plum Ornament",
    orientation: "portrait",
    background: { type: "color", color: "#fbf6fc" },
    elements: centeredPortrait({
      org: "Atom Code Academy", title: "Certificate of Merit", titleFont: "palatino", titleColor: "#4a1d5e",
      nameFont: "script", nameColor: "#7700ff", accent: "#8b33ff", accentSoft: "#8b33ff44",
      muted: "#8a7d96", body: BODY, qrDark: "#4a1d5e",
    }),
  },
  {
    name: "Mono Slate",
    orientation: "landscape",
    background: { type: "color", color: "#10141c" },
    elements: centeredLandscape({
      org: "Atom Code Academy", title: "// certificate_earned", titleFont: "mono", titleColor: "#e8edf4",
      nameFont: "mono", nameColor: "#39d98a", accent: "#39d98a", accentSoft: "#39d98a44",
      courseColor: "#7aa5ff", muted: "#8b94a7", body: BODY, qrDark: "#e8edf4", courseFont: "mono",
    }),
  },
  {
    name: "Teal Modern",
    orientation: "landscape",
    background: { type: "color", color: "#ffffff" },
    elements: [
      { id: elId(), type: "rect", x: 0, y: 0, w: LW, h: 118, fill: "#0e7c7b" },
      { id: elId(), type: "rect", x: 0, y: LH - 96, w: LW, h: 96, fill: "#0a5c5b" },
      { id: elId(), type: "rect", x: 24, y: 142, w: LW - 48, h: LH - 262, fill: "none", stroke: "#0e7c7b33", strokeWidth: 1.5 },
      text({ x: 40, y: 34, w: LW - 80, text: "ATOM CODE ACADEMY", fontSize: 14, bold: true, color: "#ffffff", fontFamily: "trebuchet" }),
      text({ x: 120, y: 170, w: LW - 240, text: "Certificate of Achievement", fontSize: 42, fontFamily: "trebuchet", bold: true, color: "#0a3d3c" }),
      text({ x: 170, y: 250, w: LW - 340, text: "proudly awarded to", fontSize: 14, color: "#62756f" }),
      text({ x: 120, y: 278, w: LW - 240, text: "{{name}}", fontSize: 48, fontFamily: "georgia", bold: true, color: "#0e7c7b" }),
      text({ x: 170, y: 372, w: LW - 340, text: "{{course}}", fontSize: 18, bold: true, color: "#0a3d3c", fontFamily: "verdana" }),
      text({ x: 190, y: 410, w: LW - 380, text: BODY, fontSize: 13, color: "#5a6b66", lineHeight: 1.5 }),
      text({ x: 180, y: LH - 66, w: LW - 420, text: "Issued {{issuedAt}} · {{certId}} · valid until {{expiresAt}}", fontSize: 11, color: "#cfe3e0", align: "left" }),
      text({ x: 64, y: LH - 130, w: 260, text: "{{organization}}", fontSize: 13, bold: true, align: "left", color: "#0a3d3c", fontFamily: "trebuchet" }),
      { id: elId(), type: "qr", x: LW - 128, y: LH - 82, w: 64, h: 64, dark: "#ffffff" },
    ],
  },
  {
    name: "Ruby Honor",
    orientation: "portrait",
    background: { type: "gradient", gradient: { angle: 160, stops: [{ color: "#a4163a", pos: 0 }, { color: "#5e0b22", pos: 100 }] } },
    elements: centeredPortrait({
      org: "Atom Code Academy", title: "Certificate of Honor", titleFont: "arialblack", titleColor: "#ffffff",
      nameFont: "palatino", nameColor: "#ffd977", accent: "#ffd977", accentSoft: "#ffd97755",
      muted: "#f2cdd6", body: BODY, qrDark: "#3a0715",
    }),
  },
  {
    name: "Ivory Classic",
    orientation: "landscape",
    background: { type: "color", color: "#fbf8ef" },
    elements: centeredLandscape({
      org: "Atom Code Academy", title: "Certificate of Completion", titleFont: "georgia", titleColor: "#3d2f1c",
      nameFont: "garamond", nameColor: "#7a5c1e", accent: "#a8823f", accentSoft: "#a8823f55",
      muted: "#7d7460", body: BODY, qrDark: "#3d2f1c",
    }),
  },
  {
    name: "Navy Crest",
    orientation: "portrait",
    background: { type: "color", color: "#122142" },
    elements: centeredPortrait({
      org: "Atom Code Academy", title: "Certificate of Distinction", titleFont: "trebuchet", titleColor: "#eaf0ff",
      nameFont: "georgia", nameColor: "#9fc0ff", accent: "#9fc0ff", accentSoft: "#9fc0ff44",
      muted: "#a8b4d8", body: BODY, qrDark: "#eaf0ff",
    }),
  },
  {
    name: "Forest Diploma",
    orientation: "landscape",
    background: { type: "gradient", gradient: { angle: 120, stops: [{ color: "#1d5c3f", pos: 0 }, { color: "#0d3b2e", pos: 100 }] } },
    elements: gradientLandscape({
      org: "Atom Code Academy", title: "Diploma of Completion", titleFont: "garamond", titleColor: "#f0f7f0",
      nameFont: "palatino", nameColor: "#ffffff", accent: "#9fd6a8", muted: "#cfe6d4",
      body: BODY, qrDark: "#0d3b2e",
    }),
  },
];

// ---------- run ----------
let cookie = "";
async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "superadmin@atomcode.dev", password: "Mr@1811321" }),
  });
  if (!res.ok) throw new Error("login failed: " + res.status);
  cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
}

async function create(t) {
  const res = await fetch(`${BASE}/api/templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify(t),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`FAIL ${t.name}: ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
    return false;
  }
  console.log(`OK   ${t.name} (${t.orientation}) -> ${data.template.id}`);
  return true;
}

const existing = await fetch(`${BASE}/api/templates`).then((r) => (r.ok ? r.json() : { templates: [] })).catch(() => ({ templates: [] }));
const have = new Set((existing.templates ?? []).map((t) => t.name));
console.log("existing templates:", [...have].join(", ") || "(none)");

await login();
let created = 0;
for (const t of TEMPLATES) {
  if (have.has(t.name)) {
    console.log(`SKIP ${t.name} (already exists)`);
    continue;
  }
  if (await create(t)) created++;
}
console.log(`\ncreated ${created}/${TEMPLATES.length} templates`);
