"use client";

import { Suspense } from "react";
import { useCallback, useEffect, useRef, useState } from "react";;
import { useSearchParams } from "next/navigation";
import {
  Ban, Download, Eye, FileCheck2, FileUp, Plus, RotateCcw, Trash2,
} from "lucide-react";
import {
  Badge, Button, Card, ConfirmDialog, CopyButton, EmptyState, Input, Modal,
  ModalHeader, Progress, Select, Skeleton, Textarea, useToast,
} from "@/components/ui";
import { CertRenderer } from "@/components/cert-renderer";
import { IssueModal } from "@/components/issue-modal";
import { BulkIssueModal } from "@/components/bulk-modal";
import { ApiError, api, clsx, xhrDownloadBlob } from "@/lib/client";
import { formatDate, relativeTime } from "@/lib/format";
import type { CertRow, TemplateDef } from "@/lib/types";

type StatusFilter = "all" | "valid" | "revoked" | "expired" | "expiring";

function CertificatesPageInner() {
  const { push } = useToast();
  const sp = useSearchParams();

  const [rows, setRows] = useState<CertRow[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [templateFilter, setTemplateFilter] = useState<string>("all");
  const [sort, setSort] = useState<"issued_desc" | "issued_asc" | "name_asc">("issued_desc");
  const [templates, setTemplates] = useState<TemplateDef[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [issueOpen, setIssueOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [presetTpl, setPresetTpl] = useState<string | null>(null);
  const [preview, setPreview] = useState<CertRow | null>(null);
  const [previewTpl, setPreviewTpl] = useState<TemplateDef | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CertRow | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CertRow | null>(null);
  const [zipPct, setZipPct] = useState<number | null>(null);
  const [topProgress, setTopProgress] = useState<number | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // deep links: ?issue=1&template=<id>
  useEffect(() => {
    if (sp.get("issue") === "1") setIssueOpen(true);
    const t = sp.get("template");
    if (t) {
      setPresetTpl(t);
      setTemplateFilter(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api<{ templates: TemplateDef[] }>("/api/templates").then((r) => setTemplates(r.templates)).catch(() => {});
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQ(query);
      setPage(1);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  const load = useCallback(async () => {
    setRows(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      status,
      sort,
    });
    if (debouncedQ) params.set("query", debouncedQ);
    if (templateFilter !== "all") params.set("templateId", templateFilter);
    try {
      const res = await api<{ rows: CertRow[]; total: number }>(`/api/certificates?${params}`);
      setRows(res.rows);
      setTotal(res.total);
      setSelected(new Set());
    } catch (err) {
      push({ title: "Load failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
      setRows([]);
    }
  }, [page, pageSize, status, sort, debouncedQ, templateFilter, push]);

  useEffect(() => {
    void load();
  }, [load]);

  function openPreview(c: CertRow) {
    setPreview(c);
    setPreviewTpl(null);
    api<{ template: TemplateDef }>(`/api/templates/${c.templateId}`)
      .then((r) => setPreviewTpl(r.template))
      .catch(() => setPreviewTpl(null));
  }

  const allPageSelected = rows !== null && rows.length > 0 && rows.every((r) => selected.has(r.id));
  const pages = Math.max(1, Math.ceil(total / pageSize));

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function doRevoke() {
    if (!revokeTarget) return;
    setRevokeBusy(true);
    const isRestore = revokeTarget.status === "revoked";
    try {
      await api(
        isRestore ? `/api/certificates/${revokeTarget.id}/restore` : `/api/certificates/${revokeTarget.id}/revoke`,
        { method: "POST", body: JSON.stringify({ reason: revokeReason }) }
      );
      push({
        title: isRestore ? "Certificate restored" : "Certificate revoked",
        message: `${revokeTarget.recipientName} — ${revokeTarget.code}`,
        tone: isRestore ? "ok" : "ok",
      });
      setRevokeTarget(null);
      setRevokeReason("");
      void load();
    } catch (err) {
      push({ title: "Action failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setRevokeBusy(false);
    }
  }

  async function doDelete() {
    if (!deleteTarget) return;
    try {
      await api(`/api/certificates/${deleteTarget.id}`, { method: "DELETE" });
      push({ title: "Certificate deleted", message: deleteTarget.code, tone: "ok" });
      setDeleteTarget(null);
      void load();
    } catch (err) {
      push({ title: "Delete failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    }
  }

  async function zipSelected() {
    if (selected.size === 0) return;
    setZipPct(0);
    try {
      await xhrDownloadBlob("POST", "/api/certificates/zip", { ids: [...selected] }, "atom-certs-selection.zip", (pct) => setZipPct(pct));
      push({ title: "ZIP downloaded", message: `${selected.size} certificate(s)`, tone: "ok" });
    } catch (err) {
      push({ title: "ZIP failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setZipPct(null);
    }
  }

  async function revokeSelected() {
    if (selected.size === 0) return;
    setRevokeBusy(true);
    setTopProgress(10);
    try {
      const ids = [...selected];
      let done = 0;
      for (const id of ids) {
        await api(`/api/certificates/${id}/revoke`, { method: "POST", body: JSON.stringify({ reason: "Bulk revoke" }) });
        done++;
        setTopProgress(Math.round((done / ids.length) * 100));
      }
      push({ title: "Revoked", message: `${done} certificate(s) revoked`, tone: "ok" });
      setSelected(new Set());
      void load();
    } catch (err) {
      push({ title: "Revoke failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setRevokeBusy(false);
      setTopProgress(null);
    }
  }

  const expiryCell = (c: CertRow) => {
    if (c.status === "revoked") return <span className="text-muted">—</span>;
    if (c.expiresAt === null) return <Badge tone="ok">Permanent</Badge>;
    const expired = c.expiresAt < Date.now();
    const soon = !expired && c.expiresAt < Date.now() + 30 * 86400000;
    return (
      <span className="flex flex-col">
        <span className={clsx("text-xs", expired && "text-warn line-through")}>{formatDate(c.expiresAt)}</span>
        {expired && <span className="text-[10px] text-warn font-medium">expired</span>}
        {soon && <span className="text-[10px] text-warn font-medium">expiring in {Math.max(1, Math.ceil((c.expiresAt - Date.now()) / 86400000))}d</span>}
      </span>
    );
  };

  const statusBadge = (c: CertRow) => {
    if (c.status === "revoked") return <Badge tone="danger" dot>Revoked</Badge>;
    if (c.expiresAt !== null && c.expiresAt < Date.now()) return <Badge tone="warn" dot>Expired</Badge>;
    return <Badge tone="ok" dot>Valid</Badge>;
  };

  return (
    <div className="flex flex-col gap-5">
      {topProgress !== null && <Progress value={topProgress} />}

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Certificates</h1>
          <p className="text-sm text-muted mt-0.5">Issue, download, revoke and verify every certificate you&apos;ve issued.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setBulkOpen(true)} className="pl-3 pr-3.5">
            <FileUp size={15} /> Bulk issue (CSV)
          </Button>
          <Button onClick={() => setIssueOpen(true)} className="pl-3 pr-3.5">
            <Plus size={15} /> Issue certificate
          </Button>
        </div>
      </header>

      {/* filters */}
      <Card className="p-3 flex flex-wrap items-center gap-2.5">
        <Input
          placeholder="Search name, ID, email or course…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          containerClassName="flex-1 min-w-52"
        />
        <div className="flex gap-1 flex-wrap">
          {(
            [
              { k: "all", label: "All" },
              { k: "valid", label: "Valid" },
              { k: "expiring", label: "Expiring" },
              { k: "expired", label: "Expired" },
              { k: "revoked", label: "Revoked" },
            ] as const
          ).map((s) => (
            <button
              key={s.k}
              onClick={() => {
                setStatus(s.k);
                setPage(1);
              }}
              className={clsx(
                "h-8 px-3 text-xs font-medium border rounded-[2px] transition-colors cursor-pointer",
                status === s.k ? "bg-brand text-white border-transparent" : "border-line text-muted hover:text-fg bg-surface"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <Select value={templateFilter} onChange={(e) => { setTemplateFilter(e.target.value); setPage(1); }}>
          <option value="all">All templates</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as "issued_desc")}>
          <option value="issued_desc">Newest first</option>
          <option value="issued_asc">Oldest first</option>
          <option value="name_asc">Name A→Z</option>
        </Select>
      </Card>

      {/* selection bar */}
      {selected.size > 0 && (
        <Card className="p-3 flex flex-wrap items-center gap-3 anim-fade-up border-brand/40">
          <Badge tone="brand">{selected.size} selected</Badge>
          {zipPct !== null ? (
            <div className="flex items-center gap-2 flex-1 min-w-40">
              <Progress value={zipPct} className="flex-1" />
              <span className="text-xs text-muted tabular-nums">{zipPct}%</span>
            </div>
          ) : (
            <Button size="sm" onClick={zipSelected}>
              <Download size={13} /> Download ZIP
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={revokeSelected} loading={revokeBusy}>
            <Ban size={13} /> Revoke selected
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
        </Card>
      )}

      {/* table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead>
              <tr className="bg-surface2 border-b border-line text-left text-xs text-muted">
                <th className="px-3 py-2.5 w-9">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={() =>
                      setSelected((prev) => {
                        const next = new Set(prev);
                        if (allPageSelected) rows?.forEach((r) => next.delete(r.id));
                        else rows?.forEach((r) => next.add(r.id));
                        return next;
                      })
                    }
                    className="accent-[var(--brand)] cursor-pointer"
                    aria-label="Select all on page"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">Certificate ID</th>
                <th className="px-3 py-2.5 font-medium">Recipient</th>
                <th className="px-3 py-2.5 font-medium">Course</th>
                <th className="px-3 py-2.5 font-medium hidden lg:table-cell">Template</th>
                <th className="px-3 py-2.5 font-medium">Issued</th>
                <th className="px-3 py-2.5 font-medium">Expiry</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows === null
                ? [...Array(Math.min(pageSize, 8))].map((_, i) => (
                    <tr key={i} className="border-b border-line">
                      <td colSpan={9} className="px-3 py-2"><Skeleton className="h-8" /></td>
                    </tr>
                  ))
                : rows.length === 0
                  ? (
                    <tr>
                      <td colSpan={9}>
                        <EmptyState
                          icon={<FileCheck2 size={22} />}
                          title="No certificates found"
                          hint="Try adjusting filters, or issue your first certificate."
                          action={<Button onClick={() => setIssueOpen(true)}>Issue certificate</Button>}
                        />
                      </td>
                    </tr>
                  )
                : rows.map((c) => (
                    <tr key={c.id} className="border-b border-line last:border-0 hover:bg-surface2/60 transition-colors">
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={selected.has(c.id)}
                          onChange={() => toggleRow(c.id)}
                          className="accent-[var(--brand)] cursor-pointer"
                          aria-label={`Select ${c.code}`}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-1.5 font-mono text-xs text-fg/90">
                          {c.code}
                          <CopyButton text={c.code} />
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium leading-tight">{c.recipientName}</p>
                        {c.recipientEmail && <p className="text-[11px] text-muted">{c.recipientEmail}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted max-w-40 truncate">{c.course ?? "—"}</td>
                      <td className="px-3 py-2.5 text-xs hidden lg:table-cell">{c.templateName ?? <span className="text-muted line-through">deleted</span>}</td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-col">
                          <span className="text-xs">{formatDate(c.issuedAt)}</span>
                          <span className="text-[10px] text-muted">{relativeTime(c.issuedAt)}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5">{expiryCell(c)}</td>
                      <td className="px-3 py-2.5">{statusBadge(c)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-0.5">
                          <Button variant="ghost" size="icon" title="Preview" aria-label="Preview" onClick={() => openPreview(c)}>
                            <Eye size={15} />
                          </Button>
                          <a
                            href={`/api/certificates/${c.id}/pdf?dl=1`}
                            title="Download PDF"
                            className="inline-flex items-center justify-center h-9 w-9 text-muted hover:text-brand hover:bg-surface2 rounded-[2px] transition-colors"
                          >
                            <Download size={15} />
                          </a>
                          {c.status === "revoked" ? (
                            <Button
                              variant="ghost" size="icon" title="Restore" aria-label="Restore"
                              onClick={() => { setRevokeTarget(c); setRevokeReason(""); }}
                            >
                              <RotateCcw size={15} />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost" size="icon" title="Revoke" aria-label="Revoke"
                              className="hover:text-danger"
                              onClick={() => { setRevokeTarget(c); setRevokeReason(""); }}
                            >
                              <Ban size={15} />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" title="Delete" aria-label="Delete" className="hover:text-danger" onClick={() => setDeleteTarget(c)}>
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        {/* pagination */}
        {rows !== null && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-t border-line bg-surface2/50 text-xs text-muted">
            <span>
              Showing <b className="text-fg">{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}</b> of <b className="text-fg">{total}</b>
            </span>
            <div className="flex items-center gap-2">
              <Select value={String(pageSize)} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
                <option value="10">10 / page</option>
                <option value="25">25 / page</option>
                <option value="50">50 / page</option>
              </Select>
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</Button>
              <span className="tabular-nums px-1">Page {page} / {pages}</span>
              <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</Button>
            </div>
          </div>
        )}
      </Card>

      {/* single issue */}
      <IssueModal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        templates={templates}
        presetTemplateId={presetTpl}
        onIssued={() => void load()}
      />

      {/* bulk issue */}
      <BulkIssueModal open={bulkOpen} onClose={() => setBulkOpen(false)} templates={templates} onIssued={() => void load()} />

      {/* preview modal */}
      <Modal open={preview !== null} onClose={() => setPreview(null)} size="xl">
        {preview && (
          <>
            <ModalHeader title={preview.recipientName} subtitle={`${preview.course ?? "—"} · ${preview.code}`} onClose={() => setPreview(null)} />
            <div className="p-5 overflow-auto max-h-[64vh] flex items-center justify-center">
              {previewTpl ? (
                <CertRenderer
                  template={previewTpl}
                  data={{
                    code: preview.code,
                    recipientName: preview.recipientName,
                    recipientEmail: preview.recipientEmail,
                    course: preview.course,
                    issuedAt: preview.issuedAt,
                    expiresAt: preview.expiresAt,
                  }}
                  scale={previewTpl.orientation === "portrait" ? 0.58 : 0.62}
                  className="shadow-md"
                />
              ) : (
                <Skeleton className="w-[420px] h-[300px]" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 px-5 py-4 border-t border-line">
              <Badge tone={preview.status === "revoked" ? "danger" : preview.expiresAt && preview.expiresAt < Date.now() ? "warn" : "ok"} dot>
                {preview.status === "revoked" ? "Revoked" : preview.expiresAt && preview.expiresAt < Date.now() ? "Expired" : "Valid"}
              </Badge>
              <span className="text-xs text-muted">Issued {formatDate(preview.issuedAt)}</span>
              <span className="text-xs text-muted">· Expires {preview.expiresAt ? formatDate(preview.expiresAt) : "never (permanent)"}</span>
              <div className="ml-auto flex gap-2">
                <a
                  href={`/api/certificates/${preview.id}/pdf?dl=1`}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium bg-surface border border-line rounded-[2px] shadow-sm hover:bg-surface2 transition-colors"
                >
                  <Download size={13} /> PDF
                </a>
                <Button variant="secondary" size="sm" onClick={() => setPreview(null)}>Close</Button>
              </div>
            </div>
          </>
        )}
      </Modal>

      {/* revoke / restore */}
      <ConfirmDialog
        open={revokeTarget !== null}
        title={
          revokeTarget?.status === "revoked"
            ? `Restore "${revokeTarget?.recipientName}"?`
            : `Revoke "${revokeTarget?.recipientName}"?`
        }
        message={
          revokeTarget?.status === "revoked"
            ? "The certificate will become valid again (unless it has expired)."
            : "Revoked certificates immediately fail public verification. This is logged in the audit trail."
        }
        confirmLabel={revokeTarget?.status === "revoked" ? "Restore" : "Revoke certificate"}
        danger={revokeTarget?.status !== "revoked"}
        loading={revokeBusy}
        onConfirm={doRevoke}
        onClose={() => { setRevokeTarget(null); setRevokeReason(""); }}
      >
        {revokeTarget?.status !== "revoked" && (
          <Textarea
            label="Reason (shown on the public verification page)"
            rows={2}
            placeholder="e.g. Issued in error — duplicate record"
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
          />
        )}
      </ConfirmDialog>

      {/* delete */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Permanently delete ${deleteTarget?.code}?`}
        message="This removes the certificate and its verification record. Prefer revoking when possible — deletion cannot be undone."
        confirmLabel="Delete forever"
        danger
        onConfirm={doDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

// useSearchParams() requires a Suspense boundary during static prerender
export default function CertificatesPage() {
  return (
    <Suspense fallback={null}>
      <CertificatesPageInner />
    </Suspense>
  );
}
