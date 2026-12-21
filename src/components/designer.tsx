"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine, ArrowUpToLine, Braces, ChevronDown, Copy, Eye, EyeOff, Image as ImageIcon,
  Layers, Link2, Minus, Move3d, Plus, QrCode, RectangleHorizontal, Redo2, Save, Square, Trash2,
  Type, Undo2, X,
} from "lucide-react";

import { A4, DYNAMIC_FIELDS, type BackgroundSpec, type FontFamily, type TemplateDef, type TemplateElement } from "@/lib/types";
import { CertRenderer } from "@/components/cert-renderer";
import { Button, ConfirmDialog, Input, Select, Textarea, useToast } from "@/components/ui";
import { ApiError, api, clsx } from "@/lib/client";

type Doc = Pick<TemplateDef, "name" | "orientation" | "background" | "elements">;

interface Props {
  initial?: TemplateDef | null;
  presetName?: string;
  onClose: (saved?: TemplateDef) => void;
}

const SWATCHES = ["#7700ff", "#17131f", "#ffffff", "#5e00cc", "#b78cff", "#c9a855", "#cf284e", "#0c8a62", "#6f6880", "#fbf8ef"];

// 13 font families — web-safe stacks for live preview; PDF approximates with standard-14
const FONTS: { value: FontFamily; label: string }[] = [
  { value: "sans", label: "Sans — Helvetica / Arial" },
  { value: "serif", label: "Serif — Times New Roman" },
  { value: "mono", label: "Mono — Courier New" },
  { value: "georgia", label: "Georgia" },
  { value: "palatino", label: "Palatino / Book Antiqua" },
  { value: "garamond", label: "Garamond" },
  { value: "arialblack", label: "Arial Black" },
  { value: "verdana", label: "Verdana" },
  { value: "tahoma", label: "Tahoma" },
  { value: "trebuchet", label: "Trebuchet MS" },
  { value: "impact", label: "Impact" },
  { value: "script", label: "Script — Brush Script MT" },
  { value: "comic", label: "Comic Sans MS" },
];

function elId() {
  return "el-" + Math.random().toString(36).slice(2, 10);
}

function newElement(type: string, x: number, y: number): TemplateElement {
  switch (type) {
    case "heading":
      return { id: elId(), type: "text", x, y, w: 420, text: "Certificate of Achievement", fontSize: 36, fontFamily: "garamond", bold: true, color: "#17131f", align: "center", lineHeight: 1.2 };
    case "subheading":
      return { id: elId(), type: "text", x, y, w: 420, text: "SUBHEADING", fontSize: 16, fontFamily: "verdana", bold: true, color: "#6f6880", align: "center", lineHeight: 1.3 };
    case "body":
      return { id: elId(), type: "text", x, y, w: 420, text: "Body text — describe the achievement, program or credential here.", fontSize: 13, fontFamily: "sans", color: "#6f6880", align: "center", lineHeight: 1.5 };
    case "divider":
      return { id: elId(), type: "rect", x, y, w: 200, h: 2, fill: "#7700ff" };
    case "rect":
      return { id: elId(), type: "rect", x, y, w: 240, h: 120, fill: "none", stroke: "#7700ff", strokeWidth: 2 };
    case "qr":
      return { id: elId(), type: "qr", x, y, w: 90, h: 90, dark: "#111111" };
    case "image":
      return { id: elId(), type: "image", x, y, w: 160, h: 90, src: "" };
    default:
      {
        const isName = type === "name";
        return {
          id: elId(), type: "text", x, y, w: 420,
          text: `{{${type}}}`,
          fontSize: isName ? 44 : 20,
          fontFamily: isName ? "palatino" : "sans",
          bold: true,
          color: "#17131f",
          align: "center",
          lineHeight: 1.2,
        };
      }
  }
}

function layerLabel(el: TemplateElement): string {
  if (el.type === "text") {
    const t = (el.text ?? "").replace(/\s+/g, " ").trim();
    return t.length > 26 ? t.slice(0, 26) + "…" : t || "Text";
  }
  if (el.type === "image") return el.src ? "Image" : "Image (no URL)";
  if (el.type === "rect") return (el.h ?? 1) <= 4 ? "Divider line" : "Rectangle";
  return "Verification QR";
}

function layerIcon(el: TemplateElement) {
  if (el.type === "text") return <Type size={12} />;
  if (el.type === "image") return <ImageIcon size={12} />;
  if (el.type === "rect") return <RectangleHorizontal size={12} />;
  return <QrCode size={12} />;
}

type SectionKey = "content" | "shapes" | "background";

export function Designer({ initial, presetName, onClose }: Props) {
  const { push } = useToast();
  const [doc, setDoc] = useState<Doc>(
    initial
      ? { name: initial.name, orientation: initial.orientation, background: initial.background, elements: initial.elements }
      : {
          name: presetName || "Untitled template",
          orientation: "landscape",
          background: { type: "color", color: "#ffffff" },
          elements: [],
        }
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.6);
  const [saving, setSaving] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);
  const [closeConfirm, setCloseConfirm] = useState(false);
  const [guides, setGuides] = useState({ v: false, h: false });
  const [openSection, setOpenSection] = useState<SectionKey | null>("content");

  const [past, setPast] = useState<Doc[]>([]);
  const [future, setFuture] = useState<Doc[]>([]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string; mode: "move" | "w" | "h" | "wh"; startX: number; startY: number;
    orig: TemplateElement; guideV: boolean; guideH: boolean;
  } | null>(null);
  const commitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const size = doc.orientation === "portrait" ? A4.portrait : A4.landscape;
  const dirty = useMemo(() => {
    if (!initial) return doc.elements.length > 0 || doc.name !== (presetName || "Untitled template");
    return (
      doc.name !== initial.name ||
      doc.orientation !== initial.orientation ||
      JSON.stringify(doc.background) !== JSON.stringify(initial.background) ||
      JSON.stringify(doc.elements) !== JSON.stringify(initial.elements)
    );
  }, [doc, initial, presetName]);

  const snapshot = useCallback(() => setPast((p) => [...p.slice(-49), doc]), [doc]);

  const commit = useCallback(
    (next: Doc | ((d: Doc) => Doc), immediate = false) => {
      setDoc((cur) => {
        const nextDoc = typeof next === "function" ? next(cur) : next;
        if (immediate) {
          setPast((p) => [...p.slice(-49), cur]);
          setFuture([]);
        }
        return nextDoc;
      });
      if (!immediate) {
        // debounce history entries for continuous edits (typing, sliders)
        if (commitTimer.current) clearTimeout(commitTimer.current);
        commitTimer.current = setTimeout(() => {
          setPast((p) => [...p.slice(-49), doc]);
          setFuture([]);
        }, 500);
      }
    },
    [doc]
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const prev = p[p.length - 1];
      setFuture((f) => [doc, ...f.slice(0, 49)]);
      setDoc(prev);
      return p.slice(0, -1);
    });
  }, [doc]);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast((p) => [...p, doc]);
      setDoc(next);
      return f.slice(1);
    });
  }, [doc]);

  // fit zoom to viewport
  const fitZoom = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const z = Math.min((el.clientWidth - 72) / size.w, (el.clientHeight - 72) / size.h);
    setZoom(Math.min(Math.max(z, 0.2), 1.4));
  }, [size.w, size.h]);

  useEffect(() => {
    fitZoom();
    const onResize = () => fitZoom();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [fitZoom]);

  const selected = doc.elements.find((e) => e.id === selectedId) ?? null;

  const updateSelected = useCallback(
    (patch: Partial<TemplateElement>, immediate = false) => {
      if (!selectedId) return;
      commit(
        (d) => ({ ...d, elements: d.elements.map((e) => (e.id === selectedId ? { ...e, ...patch } : e)) }),
        immediate
      );
    },
    [selectedId, commit]
  );

  const addElement = useCallback(
    (type: string, atX?: number, atY?: number) => {
      const el = newElement(type, 0, 0);
      const elW = el.w;
      const wrap = wrapRef.current;
      const viewW = size.w / zoom;
      const viewH = size.h / zoom;
      const centerX = atX ?? (wrap ? Math.min(viewW / 2 - elW / 2 + (doc.elements.length % 4) * 16, size.w - elW - 20) : size.w / 2 - elW / 2);
      const centerY = atY ?? Math.max(60, viewH / 2 - 60 + (doc.elements.length % 4) * 14);
      el.x = Math.round(Math.min(Math.max(centerX, 0), Math.max(size.w - elW, 0)));
      el.y = Math.round(Math.min(Math.max(centerY, 0), size.h - (el.h ?? el.fontSize ?? 30)));
      snapshot();
      setFuture([]);
      commit((d) => ({ ...d, elements: [...d.elements, el] }), true);
      setSelectedId(el.id);
    },
    [commit, snapshot, doc.elements.length, size.w, size.h, zoom]
  );

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    snapshot();
    setFuture([]);
    commit((d) => ({ ...d, elements: d.elements.filter((e) => e.id !== selectedId) }), true);
    setSelectedId(null);
  }, [selectedId, commit, snapshot]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    const copy = { ...structuredClone(selected), id: elId(), x: selected.x + 16, y: selected.y + 16 };
    snapshot();
    setFuture([]);
    commit((d) => ({ ...d, elements: [...d.elements, copy] }), true);
    setSelectedId(copy.id);
  }, [selected, commit, snapshot]);

  // ---- layers panel operations ----
  const moveLayer = useCallback(
    (id: string, dir: -1 | 1) => {
      commit((d) => {
        const idx = d.elements.findIndex((e) => e.id === id);
        const to = idx + dir;
        if (idx < 0 || to < 0 || to >= d.elements.length) return d;
        const els = [...d.elements];
        const [item] = els.splice(idx, 1);
        els.splice(to, 0, item);
        return { ...d, elements: els };
      }, true);
    },
    [commit]
  );

  const toggleLayerHidden = useCallback(
    (id: string) => {
      commit(
        (d) => ({ ...d, elements: d.elements.map((e) => (e.id === id ? { ...e, hidden: !e.hidden } : e)) }),
        true
      );
    },
    [commit]
  );

  const reorder = useCallback(
    (dir: -1 | 1) => {
      if (selectedId) moveLayer(selectedId, dir);
    },
    [selectedId, moveLayer]
  );

  // ---- drag & resize ----
  const onElementPointerDown = useCallback(
    (e: React.PointerEvent, el: TemplateElement, mode: "move" | "w" | "h" | "wh" = "move") => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      setSelectedId(el.id);
      dragRef.current = {
        id: el.id, mode, startX: e.clientX, startY: e.clientY,
        orig: { ...el }, guideV: false, guideH: false,
      };
    },
    []
  );

  useEffect(() => {
    function onMove(e: PointerEvent) {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;
      const centerSnap = (pos: number, sizeAtCenter: number, page: number, tol = 4) => {
        const c = pos + sizeAtCenter / 2;
        return Math.abs(c - page / 2) < tol ? page / 2 - sizeAtCenter / 2 : null;
      };
      setDoc((d) => ({
        ...d,
        elements: d.elements.map((el) => {
          if (el.id !== drag.id) return el;
          if (drag.mode === "move") {
            let x = Math.round(drag.orig.x + dx);
            let y = Math.round(drag.orig.y + dy);
            const snapX = centerSnap(x, el.w, size.w);
            if (snapX !== null) { x = Math.round(snapX); drag.guideV = true; } else drag.guideV = false;
            const h = el.h ?? el.fontSize ?? 24;
            const snapY = centerSnap(y, h, size.h);
            if (snapY !== null) { y = Math.round(snapY); drag.guideH = true; } else drag.guideH = false;
            return { ...el, x: Math.max(-40, Math.min(x, size.w + 40)), y: Math.max(-40, Math.min(y, size.h + 40)) };
          }
          if (drag.mode === "w" || drag.mode === "wh") {
            return { ...el, w: Math.max(8, Math.min(Math.round(drag.orig.w + dx), size.w * 1.5)) };
          }
          return { ...el, h: Math.max(1, Math.round((drag.orig.h ?? 1) + dy)) };
        }),
      }));
      setGuides({ v: drag.guideV, h: drag.guideH });
    }
    function onUp() {
      if (dragRef.current) {
        setGuides({ v: false, h: false });
        setPast((p) => [...p.slice(-49), doc]);
        setFuture([]);
        dragRef.current = null;
      }
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [zoom, size.w, size.h, doc]);

  // ---- keyboard ----
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (meta && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (meta && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelected();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === "Escape") {
        setSelectedId(null);
      } else if (e.key.startsWith("Arrow") && selected) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        updateSelected({ x: selected.x + dx, y: selected.y + dy });
      }
    },
    [undo, redo, duplicateSelected, deleteSelected, selectedId, selected, updateSelected]
  );

  // ---- image by URL (the only image source) ----
  const [imgUrlDraft, setImgUrlDraft] = useState("");
  const [bgUrlDraft, setBgUrlDraft] = useState("");
  const [elUrlDraft, setElUrlDraft] = useState("");
  useEffect(() => {
    // reset the per-element URL field when the selection changes
    const src = selected?.src ?? "";
    setElUrlDraft(/^https:\/\//i.test(src) ? src : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const isValidImageUrl = (v: string) => /^https:\/\/[^\s"'<>\\]+$/i.test(v.trim());

  function applyImageUrl(url: string, target: "element" | "background"): boolean {
    const v = url.trim();
    if (!isValidImageUrl(v)) {
      push({ title: "Invalid image URL", message: "Use a direct https:// link to a PNG/JPEG/WebP image", tone: "warn" });
      return false;
    }
    snapshot();
    setFuture([]);
    if (target === "background") {
      commit((d) => ({ ...d, background: { type: "image", image: v } }), true);
    } else {
      const el: TemplateElement = { id: elId(), type: "image", x: 40, y: 40, w: 160, h: 90, src: v };
      commit((d) => ({ ...d, elements: [...d.elements, el] }), true);
      setSelectedId(el.id);
    }
    push({ title: "Image added", message: "Loaded from URL", tone: "ok" });
    return true;
  }

  // ---- save ----
  async function save() {
    setSaving(true);
    try {
      const payload = { name: doc.name.trim() || "Untitled template", orientation: doc.orientation, background: doc.background, elements: doc.elements };
      const res = initial
        ? await api<{ template: TemplateDef }>(`/api/templates/${initial.id}`, { method: "PUT", body: JSON.stringify(payload) })
        : await api<{ template: TemplateDef }>("/api/templates", { method: "POST", body: JSON.stringify(payload) });
      push({ title: "Template saved", message: res.template.name, tone: "ok" });
      setSavedOnce(true);
      onClose(res.template);
    } catch (err) {
      push({ title: "Save failed", message: err instanceof ApiError ? err.message : "Unknown error", tone: "danger" });
    } finally {
      setSaving(false);
    }
  }

  // ---- background editing ----
  const bg = doc.background;
  // local tab state: switching to "image" doesn't commit until a URL is applied
  const [bgTab, setBgTab] = useState<"color" | "gradient" | "image">(bg.type);
  useEffect(() => setBgTab(bg.type), [bg.type]);

  function setBgTabAndMaybeBg(t: "color" | "gradient" | "image") {
    if (t === "image") {
      setBgTab("image"); // show the URL panel; background commits only on Apply URL
      return;
    }
    setBgTab(t);
    if (bg.type === t) return;
    if (t === "color") setBackground({ type: "color", color: "#ffffff" });
    else setBackground({ type: "gradient", gradient: { angle: 135, stops: [{ color: "#150b2e", pos: 0 }, { color: "#7700ff", pos: 100 }] } });
  }

  function setBackground(next: BackgroundSpec) {
    snapshot();
    setFuture([]);
    commit((d) => ({ ...d, background: next }), true);
  }

  // drop from palette
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    const type = e.dataTransfer.getData("application/atom-el");
    if (!type) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    addElement(type, (e.clientX - rect.left) / zoom, (e.clientY - rect.top) / zoom);
  }

  const sel = selected;
  const hasH = sel && (sel.type === "rect" || sel.type === "image" || sel.type === "qr");
  const grad = bg.type === "gradient" && bg.gradient ? bg.gradient : null;
  const layers = [...doc.elements].reverse(); // topmost layer first (Photoshop order)

  return (
    <div className="fixed inset-0 z-[90] bg-bg flex flex-col outline-none" tabIndex={0} onKeyDown={onKeyDown}>
      {/* ---- top bar: current template settings ---- */}
      <header className="h-14 shrink-0 bg-surface border-b border-line flex items-center gap-2 px-3 sm:px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => (dirty && !savedOnce ? setCloseConfirm(true) : onClose())}
          aria-label="Close designer"
          title="Close"
        >
          <X size={17} />
        </Button>
        <input
          value={doc.name}
          onChange={(e) => commit((d) => ({ ...d, name: e.target.value }))}
          className="font-semibold text-sm bg-transparent border border-transparent hover:border-line focus:border-brand rounded-[2px] px-2 py-1.5 w-36 sm:w-64 focus:outline-none transition-colors"
          placeholder="Template name"
        />
        <div className="flex items-center gap-1 bg-surface2 border border-line rounded-[2px] p-0.5">
          {(["landscape", "portrait"] as const).map((o) => (
            <button
              key={o}
              onClick={() => {
                if (o === doc.orientation) return;
                snapshot(); setFuture([]);
                commit((d) => ({ ...d, orientation: o }), true);
                setTimeout(fitZoom, 0);
              }}
              className={clsx(
                "h-7 px-2.5 text-xs font-medium rounded-[2px] transition-colors cursor-pointer capitalize",
                doc.orientation === o ? "bg-brand text-white" : "text-muted hover:text-fg"
              )}
            >
              {o}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <div className="hidden sm:flex items-center gap-0.5">
            <Button variant="ghost" size="icon" onClick={undo} disabled={past.length === 0} aria-label="Undo" title="Undo (Ctrl+Z)">
              <Undo2 size={15} />
            </Button>
            <Button variant="ghost" size="icon" onClick={redo} disabled={future.length === 0} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
              <Redo2 size={15} />
            </Button>
          </div>
          <div className="hidden md:flex items-center gap-0.5 bg-surface2 border border-line rounded-[2px] p-0.5">
            <button className="size-7 flex items-center justify-center text-muted hover:text-fg cursor-pointer" onClick={() => setZoom((z) => Math.max(0.2, z - 0.1))} title="Zoom out"><Minus size={13} /></button>
            <button className="text-xs font-medium w-12 text-center cursor-pointer hover:text-brand" onClick={fitZoom} title="Fit to screen">
              {Math.round(zoom * 100)}%
            </button>
            <button className="size-7 flex items-center justify-center text-muted hover:text-fg cursor-pointer" onClick={() => setZoom((z) => Math.min(1.5, z + 0.1))} title="Zoom in"><Plus size={13} /></button>
          </div>
          {dirty && <span className="hidden sm:inline text-[11px] text-warn mr-1">unsaved</span>}
          <Button onClick={save} loading={saving} className="pl-3 pr-3.5">
            <Save size={15} /> Save
          </Button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* ---- left palette: accordions ---- */}
        <aside className="w-56 shrink-0 bg-surface border-r border-line overflow-y-auto hidden md:flex flex-col">
          {/* Content */}
          <Accordion
            title="Content"
            icon={<Type size={13} />}
            open={openSection === "content"}
            onToggle={() => setOpenSection((s) => (s === "content" ? null : "content"))}
          >
            <PaletteItem icon={<Type size={14} />} label="Heading" dragType="heading" onClick={() => addElement("heading")} />
            <PaletteItem icon={<Type size={14} />} label="Subheading" dragType="subheading" onClick={() => addElement("subheading")} />
            <PaletteItem icon={<Type size={14} />} label="Body text" dragType="body" onClick={() => addElement("body")} />
            <p className="text-[9px] font-semibold uppercase tracking-wider text-muted px-1.5 pt-2 pb-1">Dynamic fields · auto-filled per certificate</p>
            {DYNAMIC_FIELDS.map((f) => (
              <PaletteItem key={f.key} icon={<Braces size={13} />} label={f.label} small dragType={f.key} onClick={() => addElement(f.key)} />
            ))}
          </Accordion>

          {/* Shapes & media */}
          <Accordion
            title="Shapes & media"
            icon={<Square size={13} />}
            open={openSection === "shapes"}
            onToggle={() => setOpenSection((s) => (s === "shapes" ? null : "shapes"))}
          >
            <PaletteItem icon={<Square size={13} />} label="Rectangle" dragType="rect" onClick={() => addElement("rect")} />
            <PaletteItem icon={<RectangleHorizontal size={13} />} label="Divider line" dragType="divider" onClick={() => addElement("divider")} />
            <PaletteItem icon={<QrCode size={14} />} label="Verification QR" dragType="qr" onClick={() => addElement("qr")} />
            <div className="px-1.5 pt-2 pb-1 flex flex-col gap-1">
              <button
                onClick={() => setOpenSection("shapes")}
                className="flex items-center gap-2 h-8 px-2.5 text-xs rounded-[2px] text-muted hover:bg-surface2 hover:text-fg cursor-pointer transition-colors text-left"
              >
                <Link2 size={13} /> Image from URL
              </button>
              <input
                value={imgUrlDraft}
                onChange={(e) => setImgUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (applyImageUrl(imgUrlDraft, "element")) setImgUrlDraft("");
                  }
                }}
                placeholder="https://example.com/logo.png"
                className="w-full h-7 px-2 text-[11px] font-mono bg-surface border border-line rounded-[2px] focus:outline-none focus:border-brand"
              />
              <button
                onClick={() => {
                  if (applyImageUrl(imgUrlDraft, "element")) setImgUrlDraft("");
                }}
                className="h-7 text-[11px] font-medium bg-brand text-white hover:bg-brandstrong rounded-[2px] cursor-pointer transition-colors"
              >
                Add image
              </button>
              <p className="text-[10px] text-muted/70 leading-snug">
                Direct https:// link to a PNG/JPEG/WebP — great for logos, seals or photos. Renders live; PDF export fetches it server-side.
              </p>
            </div>
          </Accordion>

          {/* Background */}
          <Accordion
            title="Background"
            icon={<ImageIcon size={13} />}
            open={openSection === "background"}
            onToggle={() => setOpenSection((s) => (s === "background" ? null : "background"))}
          >
            <div className="flex gap-1 px-1 pb-1.5">
              {(["color", "gradient", "image"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setBgTabAndMaybeBg(t)}
                  className={clsx(
                    "flex-1 h-7 text-[11px] font-medium capitalize rounded-[2px] transition-colors cursor-pointer border",
                    bgTab === t ? "bg-brand text-white border-transparent" : "border-line text-muted hover:text-fg"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
            {bgTab === "color" && (
              <div className="px-1 flex flex-col gap-1.5">
                <input
                  type="color"
                  value={bg.type === "color" ? bg.color ?? "#ffffff" : "#ffffff"}
                  onChange={(e) => setBackground({ type: "color", color: e.target.value })}
                  className="w-full h-8 cursor-pointer bg-surface2 border border-line rounded-[2px]"
                />
                <div className="flex flex-wrap gap-1">
                  {SWATCHES.map((c) => (
                    <button key={c} onClick={() => setBackground({ type: "color", color: c })} className="size-5 rounded-[2px] border border-line cursor-pointer" style={{ background: c }} title={c} />
                  ))}
                </div>
              </div>
            )}
            {bgTab === "gradient" && (
              <div className="px-1 flex flex-col gap-2">
                <label className="text-[11px] text-muted flex items-center justify-between">
                  Angle <span>{grad?.angle ?? 135}°</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={grad?.angle ?? 135}
                  onChange={(e) => setBackground({ type: "gradient", gradient: { ...grad!, angle: Number(e.target.value), stops: grad!.stops } })}
                  className="accent-[var(--brand)]"
                />
                {(grad?.stops ?? []).map((s, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={s.color}
                      onChange={(e) => {
                        const stops = grad!.stops.map((x, j) => (j === i ? { ...x, color: e.target.value } : x));
                        setBackground({ type: "gradient", gradient: { ...grad!, stops } });
                      }}
                      className="size-7 cursor-pointer bg-surface2 border border-line rounded-[2px] shrink-0"
                    />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={s.pos}
                      onChange={(e) => {
                        const stops = grad!.stops.map((x, j) => (j === i ? { ...x, pos: Number(e.target.value) } : x));
                        setBackground({ type: "gradient", gradient: { ...grad!, stops } });
                      }}
                      className="flex-1 accent-[var(--brand)]"
                    />
                    {grad && grad.stops.length > 2 && (
                      <button
                        onClick={() => setBackground({ type: "gradient", gradient: { ...grad!, stops: grad!.stops.filter((_, j) => j !== i) } })}
                        className="text-muted hover:text-danger cursor-pointer"
                        title="Remove stop"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
                {grad && grad.stops.length < 5 && (
                  <button
                    onClick={() => setBackground({ type: "gradient", gradient: { ...grad!, stops: [...grad!.stops, { color: "#ffffff", pos: 100 }] } })}
                    className="h-7 text-[11px] border border-line text-muted hover:text-brand rounded-[2px] cursor-pointer"
                  >
                    + Add color stop
                  </button>
                )}
              </div>
            )}
            {bgTab === "image" && (
              <div className="px-1">
                <p className="text-[11px] text-muted mb-1.5">
                  {bg.type === "image" && bg.image ? "Background set from URL. Paste another to replace." : "Paste an https:// image URL, then Apply. Rendered edge-to-edge."}
                </p>
                <div className="flex flex-col gap-1">
                  <input
                    value={bgUrlDraft}
                    onChange={(e) => setBgUrlDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (applyImageUrl(bgUrlDraft, "background")) setBgUrlDraft("");
                      }
                    }}
                    placeholder="https://example.com/bg.jpg"
                    className="w-full h-7 px-2 text-[11px] font-mono bg-surface border border-line rounded-[2px] focus:outline-none focus:border-brand"
                  />
                  <button
                    onClick={() => {
                      if (applyImageUrl(bgUrlDraft, "background")) setBgUrlDraft("");
                    }}
                    className="h-7 w-full text-[11px] border border-line text-muted hover:text-brand rounded-[2px] cursor-pointer"
                  >
                    Apply URL
                  </button>
                </div>
                {bg.image && (
                  <button onClick={() => setBackground({ type: "color", color: "#ffffff" })} className="mt-1.5 h-7 w-full text-[11px] border border-line text-danger hover:bg-dangersoft rounded-[2px] cursor-pointer">
                    Remove background
                  </button>
                )}
              </div>
            )}
          </Accordion>

          <p className="text-[10px] text-muted/70 leading-relaxed px-3 py-3 border-t border-line mt-auto">
            Tip: drag items onto the canvas, arrow keys nudge, Ctrl+D duplicates, Ctrl+Z undoes. Manage stacking in Layers (bottom).
          </p>
        </aside>

        {/* ---- canvas + layers ---- */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div
            ref={wrapRef}
            className="flex-1 overflow-auto flex items-center justify-center p-8 relative"
            style={{ background: "radial-gradient(circle, var(--surface-3) 1px, transparent 1px) 0 0/22px 22px, var(--bg)" }}
            onPointerDown={(e) => {
              // deselect when clicking the empty canvas (element pointerdowns stop propagation)
              if (e.target === e.currentTarget) setSelectedId(null);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
          >
            <div className="relative shadow-lg" style={{ width: size.w * zoom, height: size.h * zoom }}>
              <CertRenderer
                template={doc}
                scale={zoom}
                interactive
                selectedId={selectedId}
                onElementPointerDown={(e, el) => onElementPointerDown(e, el, "move")}
              >
                {/* selection handles (positioned in page pt space) */}
                {sel && (
                  <>
                    <Handle z={zoom} x={sel.x + sel.w} y={sel.y + (sel.h ?? sel.fontSize ?? 24) / 2} cursor="ew-resize"
                      onStart={(e) => onElementPointerDown(e, sel, "w")} />
                    {hasH && (
                      <Handle z={zoom} x={sel.x + sel.w / 2} y={sel.y + (sel.h ?? 1)} cursor="ns-resize"
                        onStart={(e) => onElementPointerDown(e, sel, "h")} />
                    )}
                    {hasH && (
                      <Handle z={zoom} x={sel.x + sel.w} y={sel.y + (sel.h ?? 1)} cursor="nwse-resize"
                        onStart={(e) => onElementPointerDown(e, sel, "wh")} />
                    )}
                  </>
                )}
                {/* snap guides */}
                {guides.v && <div className="absolute bg-brand/70" style={{ left: size.w / 2 - 0.5, top: 0, width: 1 / zoom, height: size.h }} />}
                {guides.h && <div className="absolute bg-brand/70" style={{ top: size.h / 2 - 0.5, left: 0, height: 1 / zoom, width: size.w }} />}
              </CertRenderer>
            </div>
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[11px] text-muted bg-surface border border-line rounded-[2px] px-2.5 py-1 shadow-sm">
              A4 {doc.orientation} · {size.w}×{size.h} pt · {doc.elements.length} elements
            </span>
          </div>

          {/* ---- layers panel (Photoshop-style) ---- */}
          <div className="h-40 shrink-0 bg-surface border-t border-line flex flex-col">
            <div className="h-8 shrink-0 px-3 flex items-center gap-2 border-b border-line">
              <Layers size={13} className="text-muted" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">Layers</span>
              <span className="text-[10px] text-muted/70">{doc.elements.length}</span>
              <span className="ml-auto text-[10px] text-muted/70 hidden sm:inline">top of list = frontmost</span>
            </div>
            <div className="flex-1 overflow-y-auto px-1.5 py-1">
              {layers.length === 0 && (
                <p className="text-[11px] text-muted/70 px-2 py-1.5">No layers yet — add elements from the left panel.</p>
              )}
              {layers.map((el) => (
                <div
                  key={el.id}
                  onClick={() => setSelectedId(el.id)}
                  className={clsx(
                    "group flex items-center gap-2 h-7 px-2 rounded-[2px] cursor-pointer transition-colors",
                    selectedId === el.id ? "bg-brandsoft text-brand" : "text-muted hover:text-fg hover:bg-surface2"
                  )}
                >
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleLayerHidden(el.id); }}
                    className={clsx("shrink-0 cursor-pointer transition-colors", el.hidden ? "text-muted/50 hover:text-fg" : "hover:text-brand")}
                    title={el.hidden ? "Show layer" : "Hide layer"}
                    aria-label={el.hidden ? "Show layer" : "Hide layer"}
                  >
                    {el.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                  <span className="shrink-0 flex items-center">{layerIcon(el)}</span>
                  <span className={clsx("text-[11px] truncate flex-1", el.hidden && "line-through opacity-60")}>{layerLabel(el)}</span>
                  <span className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => { e.stopPropagation(); moveLayer(el.id, 1); }}
                      className="p-0.5 cursor-pointer hover:text-brand"
                      title="Bring forward"
                      aria-label="Bring forward"
                    >
                      <ArrowUpToLine size={11} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); moveLayer(el.id, -1); }}
                      className="p-0.5 cursor-pointer hover:text-brand"
                      title="Send backward"
                      aria-label="Send backward"
                    >
                      <ArrowDownToLine size={11} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); if (selectedId === el.id) setSelectedId(null); commit((d) => ({ ...d, elements: d.elements.filter((x) => x.id !== el.id) }), true); }}
                      className="p-0.5 cursor-pointer hover:text-danger"
                      title="Delete layer"
                      aria-label="Delete layer"
                    >
                      <Trash2 size={11} />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ---- right properties ---- */}
        <aside className="w-72 shrink-0 bg-surface border-l border-line overflow-y-auto hidden lg:block">
          {!sel ? (
            <div className="p-4 flex flex-col gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Canvas</h3>
              <div className="text-xs text-muted leading-relaxed bg-surface2 border border-line rounded-[2px] p-3">
                Select an element to edit its properties, or add one from the left panel.
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="border border-line rounded-[2px] p-2.5">
                  <p className="text-muted">Elements</p>
                  <p className="text-lg font-bold mt-0.5">{doc.elements.length}</p>
                </div>
                <div className="border border-line rounded-[2px] p-2.5">
                  <p className="text-muted">Dynamic fields</p>
                  <p className="text-lg font-bold mt-0.5 text-brand">
                    {doc.elements.filter((e) => e.text?.includes("{{")).length}
                  </p>
                </div>
              </div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted mt-2">Page</h3>
              <p className="text-xs text-muted">A4 · {doc.orientation} · {size.w} × {size.h} pt</p>
            </div>
          ) : (
            <div className="p-4 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {sel.type === "text" ? "Text" : sel.type === "rect" ? "Shape" : sel.type === "qr" ? "QR code" : "Image"}
                </h3>
                <div className="flex gap-0.5">
                  <Button variant="ghost" size="icon" onClick={duplicateSelected} title="Duplicate (Ctrl+D)" aria-label="Duplicate"><Copy size={13} /></Button>
                  <Button variant="ghost" size="icon" onClick={() => reorder(-1)} title="Send backward" aria-label="Send backward"><ArrowDownToLine size={13} /></Button>
                  <Button variant="ghost" size="icon" onClick={() => reorder(1)} title="Bring forward" aria-label="Bring forward"><ArrowUpToLine size={13} /></Button>
                  <Button variant="ghost" size="icon" onClick={deleteSelected} title="Delete" aria-label="Delete" className="hover:text-danger"><Trash2 size={13} /></Button>
                </div>
              </div>

              {sel.type === "text" && sel.text?.includes("{{") && (
                <div className="flex items-center gap-1.5 bg-brandsoft text-brand text-[11px] font-medium px-2.5 py-1.5 rounded-[2px]">
                  <Braces size={12} /> Dynamic — replaced with each recipient&apos;s data
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <Input label="X" type="number" value={Math.round(sel.x)} onChange={(e) => updateSelected({ x: Number(e.target.value) }, true)} />
                <Input label="Y" type="number" value={Math.round(sel.y)} onChange={(e) => updateSelected({ y: Number(e.target.value) }, true)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input label="Width" type="number" value={Math.round(sel.w)} onChange={(e) => updateSelected({ w: Math.max(8, Number(e.target.value)) }, true)} />
                {hasH ? (
                  <Input label="Height" type="number" value={Math.round(sel.h ?? 0)} onChange={(e) => updateSelected({ h: Math.max(1, Number(e.target.value)) }, true)} />
                ) : (
                  <Input label="Font size" type="number" value={sel.fontSize ?? 14} onChange={(e) => updateSelected({ fontSize: Math.min(220, Math.max(4, Number(e.target.value))) }, true)} />
                )}
              </div>

              {sel.type === "text" && (
                <>
                  <Textarea
                    label="Content"
                    rows={3}
                    value={sel.text ?? ""}
                    onChange={(e) => updateSelected({ text: e.target.value })}
                    className="font-mono text-xs"
                    placeholder={'Hello {{name}}, ...'}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {DYNAMIC_FIELDS.slice(0, 4).map((f) => (
                      <button
                        key={f.key}
                        onClick={() => updateSelected({ text: (sel.text ?? "") + `{{${f.key}}}` })}
                        className="text-[11px] px-2 h-6 bg-surface2 border border-line text-muted hover:text-brand rounded-[2px] cursor-pointer"
                        title={`Insert {{${f.key}}}`}
                      >
                        + {f.label}
                      </button>
                    ))}
                  </div>
                  <Select
                    label={`Font (${FONTS.length} families)`}
                    value={sel.fontFamily ?? "sans"}
                    onChange={(e) => updateSelected({ fontFamily: e.target.value as FontFamily }, true)}
                  >
                    {FONTS.map((f) => (
                      <option key={f.value} value={f.value} style={{ fontFamily: fontStackForOption(f.value) }}>
                        {f.label}
                      </option>
                    ))}
                  </Select>
                  <div className="grid grid-cols-2 gap-2">
                    <Select label="Align" value={sel.align ?? "left"} onChange={(e) => updateSelected({ align: e.target.value as "left" }, true)}>
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </Select>
                    <div className="flex items-end gap-2 pb-0.5">
                      <button
                        onClick={() => updateSelected({ bold: !sel.bold })}
                        className={clsx("h-9.5 flex-1 text-xs font-bold rounded-[2px] border cursor-pointer", sel.bold ? "bg-brand text-white border-transparent" : "border-line text-muted hover:text-fg")}
                      >
                        B
                      </button>
                      <button
                        onClick={() => updateSelected({ italic: !sel.italic })}
                        className={clsx("h-9.5 flex-1 text-xs italic rounded-[2px] border cursor-pointer", sel.italic ? "bg-brand text-white border-transparent" : "border-line text-muted hover:text-fg")}
                      >
                        I
                      </button>
                      <input
                        type="color"
                        value={sel.color ?? "#111111"}
                        onChange={(e) => updateSelected({ color: e.target.value }, true)}
                        className="h-9.5 w-10 cursor-pointer bg-surface2 border border-line rounded-[2px]"
                        title="Text color"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {SWATCHES.slice(0, 7).map((c) => (
                      <button key={c} onClick={() => updateSelected({ color: c })} className="size-5 rounded-[2px] border border-line cursor-pointer" style={{ background: c }} />
                    ))}
                  </div>
                  <label className="text-[11px] text-muted flex items-center justify-between">
                    Font size <span className="tabular-nums">{sel.fontSize ?? 14} pt</span>
                  </label>
                  <input
                    type="range" min={6} max={120} value={sel.fontSize ?? 14}
                    onChange={(e) => updateSelected({ fontSize: Number(e.target.value) })}
                    className="accent-[var(--brand)]"
                  />
                  <label className="text-[11px] text-muted flex items-center justify-between">
                    Line height <span className="tabular-nums">{(sel.lineHeight ?? 1.25).toFixed(2)}</span>
                  </label>
                  <input
                    type="range" min={0.9} max={2.4} step={0.05} value={sel.lineHeight ?? 1.25}
                    onChange={(e) => updateSelected({ lineHeight: Number(e.target.value) })}
                    className="accent-[var(--brand)]"
                  />
                </>
              )}

              {sel.type === "rect" && (
                <>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted w-16">Fill</label>
                    <button
                      onClick={() => updateSelected({ fill: sel.fill === "none" || !sel.fill ? "#7700ff" : "none" })}
                      className="h-8 px-2 text-xs border border-line rounded-[2px] cursor-pointer text-muted hover:text-fg"
                    >
                      {sel.fill === "none" || !sel.fill ? "None" : "Color"}
                    </button>
                    {sel.fill && sel.fill !== "none" && (
                      <input type="color" value={sel.fill} onChange={(e) => updateSelected({ fill: e.target.value }, true)} className="h-8 w-12 cursor-pointer bg-surface2 border border-line rounded-[2px]" />
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted w-16">Border</label>
                    <input type="color" value={sel.stroke ?? "#7700ff"} onChange={(e) => updateSelected({ stroke: e.target.value }, true)} className="h-8 w-12 cursor-pointer bg-surface2 border border-line rounded-[2px]" />
                    <input
                      type="range" min={0} max={20} step={0.5} value={sel.strokeWidth ?? 1}
                      onChange={(e) => updateSelected({ strokeWidth: Number(e.target.value) })}
                      className="flex-1 accent-[var(--brand)]"
                      title="Border width"
                    />
                    <span className="text-[11px] text-muted tabular-nums w-9">{sel.strokeWidth ?? 1}</span>
                  </div>
                </>
              )}

              {sel.type === "qr" && (
                <>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-muted w-16">Color</label>
                    <input type="color" value={sel.dark ?? "#111111"} onChange={(e) => updateSelected({ dark: e.target.value }, true)} className="h-8 w-12 cursor-pointer bg-surface2 border border-line rounded-[2px]" />
                  </div>
                  <p className="text-[11px] text-muted leading-relaxed bg-surface2 border border-line rounded-[2px] p-2.5">
                    This QR encodes each certificate&apos;s verification URL (<span className="font-mono">/?id=&#123;&#123;certId&#125;&#125;</span>) so anyone can scan and validate it.
                  </p>
                </>
              )}

              {sel.type === "image" && (
                <div className="flex flex-col gap-1">
                  <Input
                    label="Image URL"
                    value={elUrlDraft}
                    onChange={(e) => setElUrlDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (isValidImageUrl(elUrlDraft)) {
                          updateSelected({ src: elUrlDraft.trim() }, true);
                          push({ title: "Image URL applied", tone: "ok" });
                        } else {
                          push({ title: "Invalid image URL", message: "Use a direct https:// link", tone: "warn" });
                        }
                      }
                    }}
                    placeholder="https://example.com/logo.png"
                    hint="https:// only · PNG/JPEG/WebP · logo, seal or photo"
                  />
                  <button
                    onClick={() => {
                      if (isValidImageUrl(elUrlDraft)) {
                        updateSelected({ src: elUrlDraft.trim() }, true);
                        push({ title: "Image URL applied", tone: "ok" });
                      } else {
                        push({ title: "Invalid image URL", message: "Use a direct https:// link", tone: "warn" });
                      }
                    }}
                    className="h-8 text-xs border border-line text-muted hover:text-brand rounded-[2px] cursor-pointer transition-colors"
                  >
                    Apply URL
                  </button>
                  {!sel.src && (
                    <p className="text-[10px] text-warn leading-snug">No URL yet — this image is empty until you apply one.</p>
                  )}
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[10px] text-muted/70 border-t border-line pt-3">
                <Move3d size={11} /> Drag to move · handles resize · arrows nudge
              </div>
            </div>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={closeConfirm}
        title="Discard unsaved changes?"
        message="Your template has changes that haven't been saved yet."
        confirmLabel="Discard"
        danger
        onConfirm={() => onClose()}
        onClose={() => setCloseConfirm(false)}
      />
    </div>
  );
}

function fontStackForOption(f: FontFamily): string {
  // native option styling (works in Chromium; harmless elsewhere)
  return f === "sans" ? "Helvetica, Arial, sans-serif"
    : f === "serif" ? "'Times New Roman', serif"
    : f === "mono" ? "'Courier New', monospace"
    : f === "georgia" ? "Georgia, serif"
    : f === "palatino" ? "'Palatino Linotype', serif"
    : f === "garamond" ? "Garamond, serif"
    : f === "arialblack" ? "'Arial Black', sans-serif"
    : f === "verdana" ? "Verdana, sans-serif"
    : f === "tahoma" ? "Tahoma, sans-serif"
    : f === "trebuchet" ? "'Trebuchet MS', sans-serif"
    : f === "impact" ? "Impact, sans-serif"
    : f === "script" ? "'Brush Script MT', cursive"
    : "'Comic Sans MS', cursive";
}

/** Single-open accordion section for the left palette. */
function Accordion({
  title, icon, open, onToggle, children,
}: {
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-line">
      <button
        onClick={onToggle}
        aria-expanded={open}
        className={clsx(
          "w-full flex items-center gap-2 h-9 px-3 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer",
          open ? "text-fg" : "text-muted hover:text-fg"
        )}
      >
        <span className="shrink-0">{icon}</span>
        <span className="flex-1 text-left">{title}</span>
        <ChevronDown size={14} className={clsx("shrink-0 transition-transform", open ? "rotate-0" : "-rotate-90")} />
      </button>
      {open && <div className="flex flex-col px-1.5 pb-2 gap-0.5">{children}</div>}
    </div>
  );
}

function PaletteItem({
  icon, label, onClick, small, dragType,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  small?: boolean;
  dragType?: string;
}) {
  return (
    <button
      draggable={Boolean(dragType)}
      onDragStart={(e) => {
        if (dragType) e.dataTransfer.setData("application/atom-el", dragType);
      }}
      onClick={onClick}
      className={clsx(
        "flex items-center gap-2 text-muted hover:text-fg hover:bg-surface2 rounded-[2px] px-2.5 transition-colors cursor-grab active:cursor-grabbing text-left",
        small ? "h-7 text-[11px]" : "h-8 text-xs"
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

function Handle({
  x, y, z, cursor, onStart,
}: {
  x: number; y: number; z: number; cursor: string;
  onStart: (e: React.PointerEvent) => void;
}) {
  return (
    <div
      className="absolute bg-white border border-brand shadow-sm"
      style={{
        left: x - 4 / z, top: y - 4 / z,
        width: 8 / z, height: 8 / z,
        cursor,
        zIndex: 50,
      }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onStart(e);
      }}
    />
  );
}
