import "server-only";
import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import type { BackgroundSpec, CertRenderData, TemplateDef, TemplateElement } from "./types";
import { A4 } from "./types";
import { resolveDynamicText } from "./format";

// ---- helpers ----

function hexToRgb(hex: string) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function lerpColor(a: string, b: string, t: number) {
  const pa = parseInt(a.replace("#", "").slice(0, 6), 16);
  const pb = parseInt(b.replace("#", "").slice(0, 6), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return rgb(r / 255, g / 255, bl / 255);
}

// Standard PDF fonts are WinAnsi-encoded; replace anything they can't encode
function sanitize(text: string): string {
  return text.replace(/\u2018|\u2019/g, "'").replace(/\u201c|\u201d/g, '"').replace(/\u2013|\u2014/g, "-").replace(/\u2022/g, "-").replace(/\t/g, "    ").replace(/[^\x00-\xFF]/g, "?");
}

function familyToStandard(family: string | undefined) {
  // PDF standard-14 has only Times/Helvetica/Courier families; web-only
  // faces (Georgia, Impact, script…) are approximated with the closest match.
  switch (family) {
    case "serif":
    case "palatino":
    case "garamond":
    case "georgia":
      return {
        reg: StandardFonts.TimesRoman,
        bold: StandardFonts.TimesRomanBold,
        italic: StandardFonts.TimesRomanItalic,
        boldItalic: StandardFonts.TimesRomanBoldItalic,
      };
    case "mono":
      return {
        reg: StandardFonts.Courier,
        bold: StandardFonts.CourierBold,
        italic: StandardFonts.CourierOblique,
        boldItalic: StandardFonts.CourierBoldOblique,
      };
    case "arialblack":
    case "impact":
      return {
        reg: StandardFonts.HelveticaBold,
        bold: StandardFonts.HelveticaBold,
        italic: StandardFonts.Helvetica,
        boldItalic: StandardFonts.HelveticaBold,
      };
    case "script":
      return {
        reg: StandardFonts.TimesRomanItalic,
        bold: StandardFonts.TimesRomanBoldItalic,
        italic: StandardFonts.TimesRomanItalic,
        boldItalic: StandardFonts.TimesRomanBoldItalic,
      };
    case "comic":
      return {
        reg: StandardFonts.Helvetica,
        bold: StandardFonts.HelveticaBold,
        italic: StandardFonts.HelveticaOblique,
        boldItalic: StandardFonts.HelveticaBoldOblique,
      };
    default: // sans, verdana, tahoma, trebuchet
      return {
        reg: StandardFonts.Helvetica,
        bold: StandardFonts.HelveticaBold,
        italic: StandardFonts.HelveticaOblique,
        boldItalic: StandardFonts.HelveticaBoldOblique,
      };
  }
}

function wrapLine(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return [text];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? cur + " " + w : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !cur) {
      cur = candidate;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawGradientStrips(page: PDFPage, w: number, h: number, angleDeg: number, stops: { color: string; pos: number }[]) {
  const N = 140;
  const theta = (angleDeg * Math.PI) / 180;
  // CSS gradient direction (0deg = to top, clockwise), converted to PDF coords (y up)
  const d = { x: Math.sin(theta), y: Math.cos(theta) };
  const p = { x: -d.y, y: d.x }; // perpendicular (strip length axis)
  const L = Math.abs(w * d.x) + Math.abs(h * d.y);
  const ext = Math.sqrt(w * w + h * h) + 6;
  const thick = L / N + 0.8;
  const center = { x: w / 2, y: h / 2 };
  const start = { x: center.x - (d.x * L) / 2, y: center.y - (d.y * L) / 2 };
  const rotDeg = (Math.atan2(p.y, p.x) * 180) / Math.PI;

  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N; // 0..1 along gradient line
    const pct = t * 100;
    let c0 = sorted[0];
    let c1 = sorted[sorted.length - 1];
    for (let s = 0; s < sorted.length - 1; s++) {
      if (pct >= sorted[s].pos && pct <= sorted[s + 1].pos) {
        c0 = sorted[s];
        c1 = sorted[s + 1];
        break;
      }
    }
    const span = Math.max(c1.pos - c0.pos, 0.0001);
    const lt = Math.min(Math.max((pct - c0.pos) / span, 0), 1);
    const color = lerpColor(c0.color, c1.color, lt);
    const px = start.x + d.x * t * L;
    const py = start.y + d.y * t * L;
    // bottom-left corner before rotation, so the strip is centered on (px,py)
    const cx = px - (ext / 2) * p.x + (thick / 2) * d.x;
    const cy = py - (ext / 2) * p.y + (thick / 2) * d.y;
    page.drawRectangle({ x: cx, y: cy, width: ext, height: thick, rotate: degrees(rotDeg), color });
  }
}

// SSRF guard: remote images may only come from public https hosts —
// loopback / private / link-local ranges are blocked before any fetch.
function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.+$/, "");
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".lan")
  ) {
    return true;
  }
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = v4.slice(1).map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  // IPv6 literals (::1, fc00::/7, fe80::/10, ULA, NAT64…) — block conservatively
  if (h.includes(":")) return true;
  return false;
}

async function fetchRemoteImage(src: string): Promise<{ bytes: Buffer; type: "png" | "jpg" } | null> {
  try {
    const u = new URL(src);
    if (u.protocol !== "https:" || isBlockedHost(u.hostname)) return null;
    const res = await fetch(u, {
      signal: AbortSignal.timeout(8000),
      redirect: "follow",
      headers: { "user-agent": "AtomCerts/1.0 (+certificate-pdf-export)" },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    const m = ct.match(/^image\/(png|jpe?g)/);
    if (!m) return null; // webp / svg are not embeddable by pdf-lib
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 2.5 * 1024 * 1024) return null;
    return { bytes, type: m[1] === "png" ? "png" : "jpg" };
  } catch {
    return null;
  }
}

async function embedDataImage(doc: PDFDocument, src: string) {
  const m = src.match(/^data:image\/(png|jpe?g);base64,(.+)$/);
  if (m) {
    const bytes = Buffer.from(m[2], "base64");
    return m[1] === "png" ? doc.embedPng(bytes) : doc.embedJpg(bytes);
  }
  if (/^https:\/\//i.test(src)) {
    const remote = await fetchRemoteImage(src);
    if (!remote) {
      console.warn(`[pdf] remote image skipped (unreachable/unsupported/private): ${src.slice(0, 120)}`);
      return null;
    }
    return remote.type === "png" ? doc.embedPng(remote.bytes) : doc.embedJpg(remote.bytes);
  }
  return null;
}

// ---- main renderer ----

export async function renderCertificatePdf(
  template: TemplateDef,
  cert: CertRenderData,
  verifyBaseUrl: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const size = template.orientation === "portrait" ? A4.portrait : A4.landscape;
  const page = doc.addPage([size.w, size.h]);
  const W = size.w;
  const H = size.h;

  doc.setTitle(`Certificate ${cert.code}`);
  doc.setSubject(cert.course ?? "Certificate");
  doc.setProducer("Atom Certs");

  // background
  const bg: BackgroundSpec = template.background;
  if (bg.type === "color" && bg.color) {
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: hexToRgb(bg.color) });
  } else if (bg.type === "gradient" && bg.gradient) {
    drawGradientStrips(page, W, H, bg.gradient.angle, bg.gradient.stops);
  } else if (bg.type === "image" && bg.image) {
    const img = await embedDataImage(doc, bg.image);
    if (img) page.drawImage(img, { x: 0, y: 0, width: W, height: H });
  }

  // fonts
  const sets = new Map<string, ReturnType<typeof familyToStandard>>();
  const getFonts = (family?: string) => {
    const key = family ?? "sans";
    if (!sets.has(key)) sets.set(key, familyToStandard(family));
    return sets.get(key)!;
  };
  const embedded = new Map<string, PDFFont>();
  const fontFor = async (el: TemplateElement): Promise<PDFFont | null> => {
    const fam = el.fontFamily ?? "sans";
    const std = getFonts(fam);
    const variant = el.bold && el.italic ? "boldItalic" : el.bold ? "bold" : el.italic ? "italic" : "reg";
    const key = fam + variant;
    if (!embedded.has(key)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      embedded.set(key, await doc.embedFont((std as any)[variant]));
    }
    return embedded.get(key) ?? null;
  };

  for (const el of template.elements) {
    if (el.hidden) continue; // layers panel visibility
    if (el.type === "rect") {
      const h = el.h ?? 1;
      const yPdf = H - el.y - h;
      if (el.fill && el.fill !== "none") {
        page.drawRectangle({ x: el.x, y: yPdf, width: el.w, height: h, color: hexToRgb(el.fill) });
      }
      if (el.stroke && (el.strokeWidth ?? 1) > 0) {
        page.drawRectangle({
          x: el.x,
          y: yPdf,
          width: el.w,
          height: h,
          borderColor: hexToRgb(el.stroke),
          borderWidth: el.strokeWidth ?? 1,
        });
      }
    } else if (el.type === "image" && el.src) {
      const img = await embedDataImage(doc, el.src);
      if (img) {
        const h = el.h ?? el.w * (img.height / img.width);
        page.drawImage(img, { x: el.x, y: H - el.y - h, width: el.w, height: h });
      }
    } else if (el.type === "qr") {
      const size = el.h ?? el.w;
      const url = `${verifyBaseUrl}/?id=${encodeURIComponent(cert.code)}`;
      const png = await QRCode.toBuffer(url, {
        margin: 0,
        width: 512,
        errorCorrectionLevel: "M",
        color: { dark: el.dark ?? "#111111", light: "#00000000" },
      });
      const img = await doc.embedPng(png);
      page.drawImage(img, { x: el.x, y: H - el.y - size, width: size, height: size });
    } else if (el.type === "text" && el.text) {
      const font = await fontFor(el);
      if (!font) continue;
      const fontSize = el.fontSize ?? 14;
      const lineHeight = el.lineHeight ?? 1.25;
      const content = resolveDynamicText(sanitize(el.text), cert);
      const lines: string[] = [];
      for (const raw of content.split("\n")) lines.push(...wrapLine(raw, font, fontSize, el.w));
      const align = el.align ?? "left";
      const color = hexToRgb(el.color ?? "#111111");
      lines.forEach((line, i) => {
        const lineTop = el.y + i * fontSize * lineHeight;
        const baseline = H - lineTop - fontSize * 0.82;
        const lineWidth = font.widthOfTextAtSize(line, fontSize);
        let x = el.x;
        if (align === "center") x = el.x + (el.w - lineWidth) / 2;
        else if (align === "right") x = el.x + el.w - lineWidth;
        page.drawText(line, { x, y: baseline, size: fontSize, font, color });
      });
    }
  }

  return doc.save();
}
