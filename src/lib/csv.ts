// Minimal but correct CSV parser for the bulk issue flow (RFC-4180-ish:
// quoted fields, escaped quotes, CRLF/newline handling). Client-side use.

export interface ParsedCsv {
  headers: string[];
  rows: string[][];
  errors: string[];
}

export function parseCsv(text: string): ParsedCsv {
  const errors: string[] = [];
  const rows: string[][] = [];
  let cur = "";
  let row: string[] = [];
  let inQuotes = false;
  let sawAny = false;

  const pushField = () => {
    row.push(cur);
    cur = "";
  };
  const pushRow = () => {
    pushField();
    // skip completely empty trailing lines
    if (row.length === 1 && row[0].trim() === "" && rows.length === 0 && !sawAny) {
      row = [];
      return;
    }
    sawAny = true;
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      pushField();
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      pushRow();
    } else {
      cur += ch;
    }
  }
  if (cur !== "" || row.length > 0) pushRow();
  if (inQuotes) errors.push("Unterminated quoted field at end of file");

  if (rows.length === 0) return { headers: [], rows: [], errors: ["CSV is empty"] };

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const dataRows = rows.slice(1).filter((r) => !(r.length === 1 && r[0].trim() === ""));
  return { headers, rows: dataRows, errors };
}

export interface CsvCertRow {
  name: string;
  email: string;
  course: string;
  expiresAtRaw: string;
  line: number;
}

export interface CsvMapResult {
  mapped: CsvCertRow[];
  invalid: { line: number; reason: string; raw: string[] }[];
  warnings: string[];
}

const DATE_KEYS = ["expiresat", "expires_at", "expiry", "expirydate", "expires"];

export function mapCsvRows(parsed: ParsedCsv): CsvMapResult {
  const invalid: CsvMapResult["invalid"] = [];
  const warnings: string[] = [];
  const mapped: CsvCertRow[] = [];

  const idx = (candidates: string[]) => parsed.headers.findIndex((h) => candidates.includes(h));
  const iName = idx(["name", "recipient", "recipientname", "full name"]);
  const iEmail = idx(["email", "recipientemail", "mail"]);
  const iCourse = idx(["course", "program", "title", "coursename"]);
  const iExp = idx(DATE_KEYS);

  if (iName === -1) {
    invalid.push({
      line: 1,
      reason: 'Missing required "name" column in the header row',
      raw: parsed.headers,
    });
    return { mapped, invalid, warnings };
  }
  if (iExp === -1) warnings.push('No "expiresAt" column — all rows will be permanent certificates');
  if (iEmail === -1) warnings.push('No "email" column — emails will be empty');
  if (iCourse === -1) warnings.push('No "course" column — course will be empty');

  parsed.rows.forEach((r, i) => {
    const line = i + 2; // header is line 1
    const name = (r[iName] ?? "").trim();
    const email = iEmail >= 0 ? (r[iEmail] ?? "").trim() : "";
    const course = iCourse >= 0 ? (r[iCourse] ?? "").trim() : "";
    const expiresAtRaw = iExp >= 0 ? (r[iExp] ?? "").trim() : "";

    if (!name) {
      invalid.push({ line, reason: "Recipient name is empty", raw: r });
      return;
    }
    if (name.length > 120) {
      invalid.push({ line, reason: "Name longer than 120 characters", raw: r });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      invalid.push({ line, reason: `Invalid email "${email}"`, raw: r });
      return;
    }
    if (course.length > 160) {
      invalid.push({ line, reason: "Course longer than 160 characters", raw: r });
      return;
    }
    mapped.push({ name, email, course, expiresAtRaw, line });
  });

  return { mapped, invalid, warnings };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseExpiryCell(raw: string): number | null | "invalid" {
  const v = raw.trim();
  if (!v || ["-", "never", "permanent", "null", "none"].includes(v.toLowerCase())) return null;
  if (ISO_DATE.test(v)) {
    const t = new Date(v + "T23:59:59Z").getTime();
    return Number.isFinite(t) ? t : "invalid";
  }
  // Excel-style dates like 12/31/2027
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const t = new Date(`${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}T23:59:59Z`).getTime();
    if (Number.isFinite(t)) return t;
  }
  return "invalid";
}

export const SAMPLE_CSV = `name,email,course,expiresAt
Amelia Charlotte Reyes,amelia@example.com,Full-Stack Web Development,
Marcus Jonathan Lee,marcus@example.com,Data Analytics Fundamentals,2027-12-31
Priya Raghavan,priya@example.com,Cloud Engineering Bootcamp,2027-06-30
`;
