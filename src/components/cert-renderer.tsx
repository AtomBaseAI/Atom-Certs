"use client";

import { A4, DYNAMIC_FIELDS, type BackgroundSpec, type CertRenderData, type TemplateDef, type TemplateElement } from "@/lib/types";
import { fontStack, resolveDynamicText } from "@/lib/format";
import { clsx } from "@/lib/client";

export function defaultCertData(): CertRenderData {
  const d = new Date();
  return {
    code: "ATOM-PRE1-VIEW-CODE",
    recipientName: DYNAMIC_FIELDS[0].sample,
    course: DYNAMIC_FIELDS[1].sample,
    issuedAt: d.getTime(),
    expiresAt: null,
    organization: "Atom Code Academy",
  };
}

export function cssBackground(bg: BackgroundSpec): React.CSSProperties {
  if (bg.type === "color" && bg.color) return { background: bg.color };
  if (bg.type === "gradient" && bg.gradient) {
    const stops = [...bg.gradient.stops].sort((a, b) => a.pos - b.pos);
    return {
      background: `linear-gradient(${bg.gradient.angle}deg, ${stops.map((s) => `${s.color} ${s.pos}%`).join(", ")})`,
    };
  }
  if (bg.type === "image" && bg.image) return { backgroundImage: `url(${bg.image})`, backgroundSize: "100% 100%" };
  return { background: "#ffffff" };
}

/**
 * Shared HTML renderer for certificate templates — used in template cards,
 * the designer, issue previews and the public verification page.
 * Coordinates are in A4 points; `scale` shrinks the whole page.
 */
export function CertRenderer({
  template,
  data,
  scale = 0.5,
  className,
  interactive = false,
  selectedId,
  onSelect,
  onElementPointerDown,
  children,
}: {
  template: Pick<TemplateDef, "orientation" | "background" | "elements">;
  data?: CertRenderData;
  scale?: number;
  className?: string;
  interactive?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onElementPointerDown?: (e: React.PointerEvent, el: TemplateElement) => void;
  children?: React.ReactNode;
}) {
  const size = template.orientation === "portrait" ? A4.portrait : A4.landscape;
  const cert = data ?? defaultCertData();

  return (
    <div
      className={clsx("relative overflow-hidden", className)}
      style={{ width: size.w * scale, height: size.h * scale }}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ width: size.w, height: size.h, transform: `scale(${scale})`, ...cssBackground(template.background) }}
      >
        {template.elements.map((el) => {
          const selected = interactive && selectedId === el.id;
          const pick = interactive
            ? (e: React.PointerEvent) => {
                e.stopPropagation();
                onSelect?.(el.id);
                onElementPointerDown?.(e, el);
              }
            : undefined;
          if (el.hidden) return null; // layers panel visibility
          if (el.type === "rect") {
            return (
              <div
                key={el.id}
                onPointerDown={pick}
                className={interactive ? "absolute cursor-move" : "absolute"}
                style={{
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h ?? 1,
                  background: el.fill && el.fill !== "none" ? el.fill : "transparent",
                  border: el.stroke ? `${el.strokeWidth ?? 1}px solid ${el.stroke}` : undefined,
                  outline: selected ? "1.5px solid var(--brand)" : undefined,
                  outlineOffset: 1,
                }}
              />
            );
          }
          if (el.type === "image" && el.src) {
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={el.id}
                src={el.src}
                alt=""
                onPointerDown={pick}
                draggable={false}
                className={clsx("absolute select-none", interactive && "cursor-move")}
                style={{
                  left: el.x,
                  top: el.y,
                  width: el.w,
                  height: el.h,
                  outline: selected ? "1.5px solid var(--brand)" : undefined,
                  outlineOffset: 1,
                }}
              />
            );
          }
          if (el.type === "qr") {
            const s = el.h ?? el.w;
            const url = `${typeof window !== "undefined" ? window.location.origin : "https://atom-certs.dev"}/?id=${encodeURIComponent(cert.code)}`;
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={el.id}
                src={`/api/qr?d=${encodeURIComponent(url)}&dark=${encodeURIComponent(el.dark ?? "#111111")}`}
                alt="Verification QR"
                draggable={false}
                onPointerDown={pick}
                className={clsx("absolute select-none", interactive && "cursor-move")}
                style={{
                  left: el.x,
                  top: el.y,
                  width: s,
                  height: s,
                  outline: selected ? "1.5px solid var(--brand)" : undefined,
                  outlineOffset: 1,
                }}
              />
            );
          }
          // text
          const content = resolveDynamicText(el.text ?? "", cert);
          return (
            <div
              key={el.id}
              onPointerDown={pick}
              className={clsx("absolute", interactive && "cursor-move select-none")}
              style={{
                left: el.x,
                top: el.y,
                width: el.w,
                fontSize: el.fontSize ?? 14,
                lineHeight: el.lineHeight ?? 1.25,
                fontFamily: fontStack(el.fontFamily),
                fontWeight: el.bold ? 700 : 400,
                fontStyle: el.italic ? "italic" : "normal",
                color: el.color ?? "#111111",
                textAlign: el.align ?? "left",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                outline: selected ? "1.5px solid var(--brand)" : undefined,
                outlineOffset: 2,
              }}
            >
              {content}
            </div>
          );
        })}
        {children}
      </div>
    </div>
  );
}

/** Fit-to-box scale for a given orientation */
export function fitScale(orientation: "portrait" | "landscape", boxW: number, boxH: number): number {
  const size = orientation === "portrait" ? A4.portrait : A4.landscape;
  return Math.min(boxW / size.w, boxH / size.h);
}
