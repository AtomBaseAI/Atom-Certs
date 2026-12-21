import { z } from "zod";
import { A4 } from "./types";

const hexColor = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Invalid color");

const dataUrlImage = z
  .string()
  .max(3_500_000, "Image too large (max ~2.5MB)")
  .regex(/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/, "Image must be a PNG/JPEG/WebP data URL");

// Remote images (logos, backgrounds) — https only, no whitespace/quote injection.
const remoteImageUrl = z
  .string()
  .max(2048, "Image URL too long (max 2048)")
  .regex(/^https:\/\/[^\s"'<>\\]+$/i, "Image URL must be a valid https:// link");

const imageSrc = z.union([dataUrlImage, remoteImageUrl]);

const gradientStop = z.object({ color: hexColor, pos: z.number().min(0).max(100) });

export const backgroundSchema = z.union([
  z.object({ type: z.literal("color"), color: hexColor }),
  z.object({
    type: z.literal("gradient"),
    gradient: z.object({ angle: z.number().min(0).max(360), stops: z.array(gradientStop).min(2).max(5) }),
  }),
  z.object({ type: z.literal("image"), image: imageSrc }),
]);

const baseElement = {
  id: z.string().min(1).max(64),
  x: z.number().min(-50).max(A4.landscape.w + 50),
  y: z.number().min(-50).max(A4.portrait.h + 50),
  w: z.number().min(2).max(A4.landscape.w + 50),
};

export const elementSchema = z.object({
  ...baseElement,
  type: z.enum(["text", "rect", "image", "qr"]),
  h: z.number().min(1).max(A4.portrait.h + 50).optional(),

  text: z.string().max(2000).optional(),
  fontSize: z.number().min(4).max(220).optional(),
  fontFamily: z.enum(["sans", "serif", "mono", "georgia", "palatino", "garamond", "arialblack", "verdana", "tahoma", "trebuchet", "impact", "script", "comic"]).optional(),
  hidden: z.boolean().optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  color: hexColor.optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  lineHeight: z.number().min(0.8).max(3).optional(),

  fill: z.union([hexColor, z.literal("none")]).optional(),
  stroke: hexColor.optional(),
  strokeWidth: z.number().min(0).max(40).optional(),

  src: imageSrc.optional(),
  dark: hexColor.optional(),
});

export const templateInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  orientation: z.enum(["portrait", "landscape"]),
  background: backgroundSchema,
  elements: z.array(elementSchema).max(120, "Too many elements (max 120)"),
});
export type TemplateInputParsed = z.infer<typeof templateInputSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
});

export const issueSingleSchema = z.object({
  templateId: z.string().min(1),
  recipientName: z.string().trim().min(1, "Recipient name is required").max(120),
  recipientEmail: z
    .union([z.literal(""), z.string().trim().email().max(200)])
    .optional()
    .transform((v) => (v ? v : null)),
  course: z.string().trim().max(160).optional().nullable().transform((v) => v || null),
  expiresAt: z.number().int().positive().nullable().optional(),
});

export const bulkRowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z
    .union([z.literal(""), z.string().trim().email().max(200)])
    .optional()
    .transform((v) => (v ? v : null)),
  course: z.string().trim().max(160).optional().transform((v) => v || null),
  expiresAt: z.number().int().positive().nullable().optional(),
});

export const bulkIssueSchema = z.object({
  templateId: z.string().min(1),
  rows: z.array(bulkRowSchema).min(1, "At least one row is required").max(300, "Max 300 rows per batch"),
});

export const revokeSchema = z.object({
  reason: z.string().trim().max(300).optional().default(""),
});

export const zipSchema = z.object({
  ids: z.array(z.string()).min(1).max(300).optional(),
  batchId: z.string().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(200)
    .refine((v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v), "Password needs letters and numbers"),
});

export const settingsSchema = z.object({
  organizationName: z.string().trim().min(1).max(120),
});

export function firstZodError(err: z.ZodError): string {
  const issue = err.issues[0];
  return issue ? `${issue.path.length ? issue.path.join(".") + ": " : ""}${issue.message}` : "Invalid input";
}
