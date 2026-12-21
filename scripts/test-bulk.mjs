// E2E: bulk generate certificates + bulk ZIP download (by batchId and by ids)
const BASE = "http://localhost:3000";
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

async function call(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: { "Content-Type": "application/json", Cookie: cookie, ...(opts.headers ?? {}) },
  });
  return res;
}

async function main() {
  await login();

  // 1. pick a seeded template
  const tpls = (await (await call("/api/templates")).json()).templates;
  const tpl = tpls.find((t) => t.name === "Ivory Classic") ?? tpls[0];
  console.log("template:", tpl.name, tpl.id);

  // 2. bulk generate 5 certificates
  const rows = [
    { name: "Amelia Charlotte Reyes", email: "amelia@example.com", course: "Full-Stack Web Development", expiresAt: null },
    { name: "Hannah Lindqvist", email: "hannah@example.com", course: "Data Engineering Bootcamp", expiresAt: Math.floor(Date.now() / 1000 + 86400 * 365) * 1000 },
    { name: "Tomasz Kowalski", email: "", course: "Cloud Architecture Fundamentals", expiresAt: null },
    { name: "Gabriel Moreira", email: "gabriel@example.com", course: "Product Design Sprint", expiresAt: Math.floor(Date.now() / 1000 + 86400 * 30) * 1000 },
    { name: "Yuki Tanaka", email: "yuki@example.com", course: "Machine Learning Foundations", expiresAt: null },
  ];
  const bulkRes = await call("/api/certificates/bulk", {
    method: "POST",
    body: JSON.stringify({ templateId: tpl.id, rows }),
  });
  const bulk = await bulkRes.json().catch(() => ({}));
  console.log("bulk issue:", bulkRes.status, "created:", bulk.created?.length ?? "-", "batchId:", bulk.batchId ?? bulk.cert?.batchId ?? "(see shape)", "keys:", Object.keys(bulk).join(","));
  if (!bulkRes.ok) throw new Error("bulk issue failed");
  const ids = (bulk.created ?? []).map((c) => c.id ?? c.cert?.id);
  const batchId = bulk.batchId ?? bulk.created?.[0]?.batchId;

  // 3. ZIP by batchId
  let zip = await call("/api/certificates/zip", { method: "POST", body: JSON.stringify({ batchId }) });
  const zip1 = Buffer.from(await zip.arrayBuffer());
  console.log("zip by batchId:", zip.status, `${(zip1.length / 1024).toFixed(0)} KB, magic:`, zip1.subarray(0, 2).toString());

  // 4. ZIP by ids (selection download)
  zip = await call("/api/certificates/zip", { method: "POST", body: JSON.stringify({ ids }) });
  const zip2 = Buffer.from(await zip.arrayBuffer());
  console.log("zip by ids:", zip.status, `${(zip2.length / 1024).toFixed(0)} KB, magic:`, zip2.subarray(0, 2).toString());

  // 5. count valid PDFs inside the batch zip (entries are DEFLATE-compressed,
  //    so we load the archive with jszip instead of grepping raw bytes)
  const JSZip = (await import("/home/z/my-project/atom-certs/node_modules/jszip/dist/jszip.min.js")).default;
  const archive = await JSZip.loadAsync(zip1);
  let validPdfs = 0, totalPdfs = 0;
  for (const n of Object.keys(archive.files).filter((n) => n.endsWith(".pdf"))) {
    totalPdfs++;
    if ((await archive.file(n).async("string")).slice(0, 5) === "%PDF-") validPdfs++;
  }
  console.log("PDFs embedded in batch zip:", validPdfs, "/", totalPdfs);

  console.log("\nBULK E2E:", zip1[0] === 0x50 && zip2[0] === 0x50 && totalPdfs >= 5 && validPdfs === totalPdfs ? "PASS" : "FAIL");
}

main().catch((e) => { console.error("FATAL", e); process.exit(1); });
