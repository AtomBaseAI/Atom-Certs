"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Copy, FileCheck2, LayoutTemplate, Pencil, Plus, Trash2,
} from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Modal, ModalHeader, Skeleton, useToast } from "@/components/ui";
import { CertRenderer } from "@/components/cert-renderer";
import { Designer } from "@/components/designer";
import { ApiError, api, clsx } from "@/lib/client";;
import { relativeTime } from "@/lib/format";
import type { TemplateDef } from "@/lib/types";

interface Tpl extends TemplateDef {
  usageCount?: number;
}

export default function TemplatesPage() {
  const { push } = useToast();
  const [templates, setTemplates] = useState<Tpl[] | null>(null);
  const [designerFor, setDesignerFor] = useState<{ mode: "create" | "edit"; tpl?: Tpl; name?: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newOrientation, setNewOrientation] = useState<"portrait" | "landscape">("landscape");
  const [deleteTpl, setDeleteTpl] = useState<Tpl | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    api<{ templates: Tpl[] }>("/api/templates").then((r) => setTemplates(r.templates)).catch(() => setTemplates([]));
  }, []);

  useEffect(load, [load]);

  async function createTemplate() {
    if (!newName.trim()) return;
    const empty = {
      name: newName.trim(),
      orientation: newOrientation,
      background: { type: "color", color: "#ffffff" },
      elements: [],
    };
    try {
      const res = await api<{ template: TemplateDef }>("/api/templates", { method: "POST", body: JSON.stringify(empty) });
      setCreateOpen(false);
      setNewName("");
      setDesignerFor({ mode: "edit", tpl: res.template });
    } catch (err) {
      push({ title: "Could not create", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    }
  }

  async function duplicate(tpl: Tpl) {
    try {
      await api("/api/templates", {
        method: "POST",
        body: JSON.stringify({
          name: `${tpl.name} (copy)`,
          orientation: tpl.orientation,
          background: tpl.background,
          elements: tpl.elements,
        }),
      });
      push({ title: "Template duplicated", tone: "ok" });
      load();
    } catch (err) {
      push({ title: "Duplicate failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    }
  }

  async function doDelete() {
    if (!deleteTpl) return;
    setDeleting(true);
    try {
      await api(`/api/templates/${deleteTpl.id}`, { method: "DELETE" });
      push({ title: "Template deleted", message: deleteTpl.name, tone: "ok" });
      setDeleteTpl(null);
      load();
    } catch (err) {
      push({ title: "Delete failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Certificate templates</h1>
          <p className="text-sm text-muted mt-0.5">
            Design A4 certificates with dynamic fields — every issued certificate fills them in automatically.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="pl-3 pr-3.5">
          <Plus size={15} /> New template
        </Button>
      </header>

      {templates === null ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="p-4">
              <Skeleton className="h-44" />
              <Skeleton className="h-4 w-2/3 mt-3" />
              <Skeleton className="h-3 w-1/3 mt-2" />
            </Card>
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={<LayoutTemplate size={22} />}
            title="No templates yet"
            hint="Create your first A4 certificate template — portrait or landscape, with drag-and-drop elements and dynamic fields."
            action={<Button onClick={() => setCreateOpen(true)}>Create template</Button>}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((t) => (
            <Card key={t.id} className="overflow-hidden group flex flex-col">
              <div className="h-48 bg-surface2 border-b border-line flex items-center justify-center overflow-hidden p-3 cursor-pointer" onClick={() => setDesignerFor({ mode: "edit", tpl: t })}>
                <div className="transition-transform duration-200 group-hover:scale-[1.03]">
                  <CertRenderer template={t} scale={t.orientation === "portrait" ? 0.26 : 0.37} className="shadow-md pointer-events-none" />
                </div>
              </div>
              <div className="p-4 flex flex-col gap-3 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{t.name}</p>
                    <p className="text-[11px] text-muted mt-0.5">Updated {relativeTime(t.updatedAt)}</p>
                  </div>
                  <Badge tone={t.orientation === "portrait" ? "brand" : "neutral"}>{t.orientation}</Badge>
                </div>
                <div className="flex items-center justify-between mt-auto">
                  <span className="text-xs text-muted">
                    {(t.usageCount ?? 0) > 0 ? `${t.usageCount} certificate${(t.usageCount ?? 0) === 1 ? "" : "s"}` : "Not used yet"}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" title="Issue with this template" aria-label="Issue" onClick={() => (window.location.href = `/dashboard/certificates?issue=1&template=${t.id}`)}>
                      <FileCheck2 size={15} />
                    </Button>
                    <Button variant="ghost" size="icon" title="Duplicate" aria-label="Duplicate" onClick={() => duplicate(t)}>
                      <Copy size={15} />
                    </Button>
                    <Button variant="ghost" size="icon" title="Delete" aria-label="Delete" className="hover:text-danger" onClick={() => setDeleteTpl(t)}>
                      <Trash2 size={15} />
                    </Button>
                    <Button variant="soft" size="sm" onClick={() => setDesignerFor({ mode: "edit", tpl: t })}>
                      <Pencil size={13} /> Edit
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* new template modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} size="md">
        <ModalHeader title="New template" subtitle="Pick a page format — you can design it fully in the next step" onClose={() => setCreateOpen(false)} />
        <div className="p-5 flex flex-col gap-4">
          <Input label="Template name" placeholder="e.g. Employee of the Month" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
          <div className="grid grid-cols-2 gap-3">
            {(["landscape", "portrait"] as const).map((o) => (
              <button
                key={o}
                onClick={() => setNewOrientation(o)}
                className={clsx(
                  "border rounded-[2px] p-4 flex flex-col items-center gap-2.5 transition-all cursor-pointer",
                  newOrientation === o ? "border-brand bg-brandsoft shadow-brand" : "border-line hover:border-linestrong bg-surface2"
                )}
              >
                <div
                  className={clsx("border-2 rounded-[2px] flex items-center justify-center text-[10px] font-medium", newOrientation === o ? "border-brand text-brand" : "border-muted/40 text-muted")}
                  style={{ width: o === "landscape" ? 64 : 46, height: o === "landscape" ? 46 : 64 }}
                >
                  A4
                </div>
                <span className={clsx("text-xs font-medium capitalize", newOrientation === o && "text-brand")}>{o}</span>
              </button>
            ))}
          </div>
          <Button onClick={createTemplate} disabled={!newName.trim()} size="lg" className="mt-1">
            Create & design
          </Button>
        </div>
      </Modal>

      {/* delete confirm */}
      <ConfirmDialog
        open={deleteTpl !== null}
        title={`Delete "${deleteTpl?.name}"?`}
        message={
          (deleteTpl?.usageCount ?? 0) > 0
            ? `This template is used by ${deleteTpl?.usageCount} certificate(s). Templates in use cannot be deleted.`
            : "This cannot be undone. Existing certificates keep their design snapshot."
        }
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={doDelete}
        onClose={() => setDeleteTpl(null)}
      />

      {/* designer */}
      {designerFor && (
        <Designer
          initial={designerFor.mode === "edit" ? designerFor.tpl ?? null : null}
          presetName={designerFor.name}
          onClose={(saved) => {
            setDesignerFor(null);
            if (saved) load();
          }}
        />
      )}
    </div>
  );
}
