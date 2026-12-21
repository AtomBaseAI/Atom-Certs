// Shared types for Atom Certs (used by client and server)

export type Orientation = "portrait" | "landscape";

// A4 in points (used as the universal canvas coordinate space)
export const A4 = {
  portrait: { w: 595.28, h: 841.89 },
  landscape: { w: 841.89, h: 595.28 },
} as const;

export interface GradientStop {
  color: string;
  pos: number; // 0..100
}

export interface BackgroundSpec {
  type: "color" | "gradient" | "image";
  color?: string;
  gradient?: { angle: number; stops: GradientStop[] };
  image?: string; // data URL
}

export type FontFamily =
  | "sans"
  | "serif"
  | "mono"
  | "georgia"
  | "palatino"
  | "garamond"
  | "arialblack"
  | "verdana"
  | "tahoma"
  | "trebuchet"
  | "impact"
  | "script"
  | "comic";

export type ElementType = "text" | "rect" | "image" | "qr";

export interface TemplateElement {
  id: string;
  type: ElementType;
  x: number; // pt from left
  y: number; // pt from top
  w: number; // pt
  h?: number; // pt (rect / image / qr)
  hidden?: boolean; // layer visibility (layers panel); hidden layers are skipped at render/PDF time

  // text
  text?: string; // may contain {{placeholders}}
  fontSize?: number;
  fontFamily?: FontFamily;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  align?: "left" | "center" | "right";
  lineHeight?: number;

  // rect
  fill?: string; // 'none' or css color
  stroke?: string;
  strokeWidth?: number;

  // image
  src?: string; // https URL (image-by-URL feature)

  // qr
  dark?: string; // qr module color
}

export interface TemplateDef {
  id: string;
  name: string;
  orientation: Orientation;
  background: BackgroundSpec;
  elements: TemplateElement[];
  createdAt: number;
  updatedAt: number;
}

export type TemplateInput = Omit<TemplateDef, "id" | "createdAt" | "updatedAt">;

export type CertStatus = "active" | "revoked";
export type EffectiveStatus = "valid" | "expired" | "revoked";

export interface CertificateDef {
  id: string;
  code: string;
  recipientName: string;
  recipientEmail: string | null;
  course: string | null;
  templateId: string;
  issuedAt: number;
  expiresAt: number | null;
  status: CertStatus;
  revokedAt: number | null;
  revokedReason: string | null;
  batchId: string | null;
}

export interface CertRow extends CertificateDef {
  templateName?: string | null;
  templateOrientation?: Orientation | null;
}

// Dynamic merge fields supported inside template text
export const DYNAMIC_FIELDS = [
  { key: "name", label: "Recipient name", sample: "Amelia Charlotte Reyes" },
  { key: "course", label: "Course / program", sample: "Full-Stack Web Development" },
  { key: "certId", label: "Certificate ID", sample: "ATOM-K7Q2-M4XP-9VHN" },
  { key: "issuedAt", label: "Issue date", sample: "December 15, 2026" },
  { key: "expiresAt", label: "Expiry date", sample: "December 15, 2027" },
  { key: "organization", label: "Organization", sample: "Atom Code Academy" },
  { key: "email", label: "Recipient email", sample: "amelia@example.com" },
] as const;

export type DynamicFieldKey = (typeof DYNAMIC_FIELDS)[number]["key"];

export interface CertRenderData {
  code: string;
  recipientName: string;
  recipientEmail?: string | null;
  course?: string | null;
  issuedAt: number;
  expiresAt: number | null;
  organization?: string;
}

// Compute the effective status (expiry is derived, not stored)
export function effectiveStatus(c: {
  status: string;
  expiresAt: number | null;
}): EffectiveStatus {
  if (c.status === "revoked") return "revoked";
  if (c.expiresAt !== null && c.expiresAt < Date.now()) return "expired";
  return "valid";
}
