// Shared formatting + dynamic text resolution (safe on client and server)

import type { CertRenderData } from "./types";

export function formatDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function relativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const suffix = diff >= 0 ? "ago" : "from now";
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ${suffix}`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ${suffix}`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ${suffix}`;
  const months = Math.round(days / 30);
  return `${months}mo ${suffix}`;
}

/**
 * Replace {{placeholders}} in template text with certificate data.
 * Unknown placeholders resolve to "".
 */
export function resolveDynamicText(text: string, data: CertRenderData): string {
  const map: Record<string, string> = {
    name: data.recipientName ?? "",
    recipientname: data.recipientName ?? "",
    course: data.course ?? "",
    certid: data.code ?? "",
    issuedat: formatDate(data.issuedAt),
    expiresat: data.expiresAt ? formatDate(data.expiresAt) : "No expiry (permanent)",
    organization: data.organization ?? "",
    email: data.recipientEmail ?? "",
    recipientemail: data.recipientEmail ?? "",
  };
  return text.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_m, key: string) => {
    const v = map[key.toLowerCase()];
    return v !== undefined ? v : "";
  });
}

export function fontStack(family: string | undefined): string {
  switch (family) {
    case "serif":
      return '"Times New Roman", Georgia, "Liberation Serif", serif';
    case "mono":
      return '"Courier New", "Liberation Mono", monospace';
    case "georgia":
      return 'Georgia, "Times New Roman", serif';
    case "palatino":
      return '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
    case "garamond":
      return 'Garamond, "EB Garamond", "Palatino Linotype", serif';
    case "arialblack":
      return '"Arial Black", "Helvetica Neue", sans-serif';
    case "verdana":
      return 'Verdana, Geneva, sans-serif';
    case "tahoma":
      return 'Tahoma, Verdana, sans-serif';
    case "trebuchet":
      return '"Trebuchet MS", "Lucida Grande", sans-serif';
    case "impact":
      return 'Impact, "Arial Black", sans-serif';
    case "script":
      return '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive';
    case "comic":
      return '"Comic Sans MS", "Comic Neue", cursive';
    default:
      return "Helvetica, Arial, 'Liberation Sans', sans-serif";
  }
}
