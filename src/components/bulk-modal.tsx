"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, FileUp } from "lucide-react";
import { Badge, Button, Card, Modal, ModalHeader, Progress, useToast } from "@/components/ui";
import { ApiError, clsx, readFileAsText, xhrDownloadBlob, xhrJson } from "@/lib/client";;
import { SAMPLE_CSV, mapCsvRows, parseCsv, parseExpiryCell } from "@/lib/csv";
import { formatDate } from "@/lib/format";
import type { TemplateDef } from "@/lib/types";

interface MappedRow {
  name: string;
  email: string | null;
  course: string | null;
  expiresAt: number | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  templates: TemplateDef[];
  onIssued?: () => void;
}

export function BulkIssueModal({ open, onClose, templates, onIssued }: Props) {
  const { push } = useToast();
  const [step, setStep] = useState(1);
  const [templateId, setTemplateId] = useState<string>("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<MappedRow[] | null>(null);
  const [invalid, setInvalid] = useState<{ line: number; reason: string }[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [result, setResult] = useState<{
    created: { id: string; code: string; name: string }[];
    failed: { name: string; reason: string }[];
  } | null>(null);
  const [zipPct, setZipPct] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setStep(templates.length ? 1 : 0);
      setTemplateId(templates[0]?.id ?? "");
      setRows(null);
      setInvalid([]);
      setWarnings([]);
      setFileName(null);
      setResult(null);
      setZipPct(null);
      setUploadPct(0);
    }
  }, [open, templates]);

  const template = useMemo(() => templates.find((t) => t.id === templateId) ?? null, [templates, templateId]);

  async function handleFile(file: File) {
    if (!file.name.toLowerCase().endsWith(".csv") && file.type !== "text/csv") {
      push({ title: "Not a CSV", message: "Upload a .csv file", tone: "warn" });
      return;
    }
    setParsing(true);
    try {
      const text = await readFileAsText(file);
      const parsed = parseCsv(text);
      const mapped = mapCsvRows(parsed);
      const out: MappedRow[] = [];
      const bad: { line: number; reason: string }[] = [
        ...parsed.errors.map((e) => ({ line: 1, reason: e })),
        ...mapped.invalid.map((inv) => ({ line: inv.line, reason: inv.reason })),
      ];
      for (const r of mapped.mapped) {
        let expiresAt: number | null = null;
        if (r.expiresAtRaw) {
          const p = parseExpiryCell(r.expiresAtRaw);
          if (p === "invalid") {
            bad.push({ line: r.line, reason: `Invalid expiry date "${r.expiresAtRaw}" (use YYYY-MM-DD or leave empty)` });
            continue;
          }
          expiresAt = p;
          if (expiresAt !== null && expiresAt < Date.now()) {
            bad.push({ line: r.line, reason: `Expiry date is in the past (${r.expiresAtRaw})` });
            continue;
          }
        }
        out.push({ name: r.name, email: r.email || null, course: r.course || null, expiresAt });
      }
      setRows(out);
      setInvalid(bad);
      setWarnings(mapped.warnings);
      setFileName(file.name);
    } finally {
      setParsing(false);
    }
  }

  async function issue() {
    if (!rows?.length || !templateId) return;
    setIssuing(true);
    setUploadPct(0);
    try {
      const res = await xhrJson<{ batchId: string; created: { id: string; code: string; name: string }[]; failed: { name: string; reason: string }[] }>(
        "POST",
        "/api/certificates/bulk",
        { templateId, rows },
        (pct) => setUploadPct(pct)
      );
      setResult(res);
      setStep(4);
      onIssued?.();
      push({ title: "Bulk issue complete", message: `${res.created.length} certificate(s) created`, tone: "ok" });
    } catch (err) {
      push({ title: "Bulk issue failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setIssuing(false);
    }
  }

  async function downloadZip() {
    if (!result?.created.length) return;
    setZipPct(0);
    try {
      await xhrDownloadBlob("POST", "/api/certificates/zip", { ids: result.created.map((c) => c.id) }, "atom-certs-batch.zip", (pct) => setZipPct(pct));
    } catch (err) {
      push({ title: "ZIP failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setZipPct(null);
    }
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "atom-certs-sample.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }

  const steps = ["Template", "Upload CSV", "Review", "Done"];

  return (
    <Modal open={open} onClose={onClose} size="xl" dismissable={!issuing}>
      <ModalHeader title="Bulk issue certificates" subtitle="Upload a CSV — one certificate per row, generated and zipped automatically" onClose={onClose} />
      {/* stepper */}
      <div className="flex items-center gap-0 px-5 py-3 border-b border-line overflow-x-auto">
        {steps.map((s, i) => (
          <div key={s} className="flex items-center shrink-0">
            <div className={clsx("flex items-center gap-2 text-xs font-medium", step > i + 1 ? "text-ok" : step === i + 1 ? "text-brand" : "text-muted")}>
              <span className={clsx(
                "size-5 rounded-full border flex items-center justify-center text-[10px]",
                step > i + 1 ? "bg-ok text-white border-ok" : step === i + 1 ? "border-brand" : "border-line"
              )}>
                {step > i + 1 ? "✓" : i + 1}
              </span>
              {s}
            </div>
            {i < steps.length - 1 && <div className={clsx("h-px w-6 sm:w-10 mx-2", step > i + 1 ? "bg-ok" : "bg-line")} />}
          </div>
        ))}
      </div>

      <div className="p-5 max-h-[62vh] overflow-y-auto">
        {step === 0 && (
          <p className="text-sm text-muted">You need at least one template before issuing certificates.</p>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {templates.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTemplateId(t.id);
                  setStep(2);
                }}
                className={clsx(
                  "border rounded-[2px] p-3.5 text-left transition-colors cursor-pointer hover:border-brand",
                  templateId === t.id ? "border-brand bg-brandsoft" : "border-line bg-surface"
                )}
              >
                <p className="text-sm font-medium truncate">{t.name}</p>
                <div className="flex items-center gap-2 mt-2">
                  <Badge tone={t.orientation === "portrait" ? "brand" : "neutral"}>{t.orientation}</Badge>
                  <span className="text-[11px] text-muted">{t.elements.length} elements</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFile(f);
              }}
              onClick={() => fileRef.current?.click()}
              className={clsx(
                "border-2 border-dashed rounded-[2px] py-10 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors text-center px-4",
                dragOver ? "border-brand bg-brandsoft" : "border-line hover:border-linestrong bg-surface2"
              )}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
              <div className={clsx("size-11 rounded-[2px] flex items-center justify-center", parsing ? "text-brand" : "bg-brandsoft text-brand")}>
                {parsing ? <span className="anim-spin inline-block size-5 rounded-full border-2 border-current border-t-transparent" /> : <FileUp size={20} />}
              </div>
              <p className="text-sm font-medium">{parsing ? "Parsing…" : "Drop your CSV here or click to browse"}</p>
              <p className="text-xs text-muted">
                Columns: <code className="font-mono">name</code> (required), <code className="font-mono">email</code>, <code className="font-mono">course</code>, <code className="font-mono">expiresAt</code> (YYYY-MM-DD, empty = permanent) · max 300 rows
              </p>
              <Button variant="soft" size="sm" onClick={(e) => { e.stopPropagation(); downloadSample(); }}>
                <FileSpreadsheet size={13} /> Download sample CSV
              </Button>
            </div>
            <button onClick={() => setStep(1)} className="text-xs text-muted hover:text-brand cursor-pointer self-start">
              ← Change template
            </button>
          </div>
        )}

        {step === 3 && rows && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
              <span className="font-medium">{fileName}</span>
              <Badge tone="ok">{rows.length} valid rows</Badge>
              {invalid.length > 0 && <Badge tone="danger">{invalid.length} invalid — will be skipped</Badge>}
              <Badge tone={rows.some((r) => r.expiresAt !== null) ? "brand" : "neutral"}>
                {rows.filter((r) => r.expiresAt === null).length} permanent · {rows.filter((r) => r.expiresAt !== null).length} time-limited
              </Badge>
            </div>
            {warnings.length > 0 && (
              <div className="bg-warnsoft border border-warn/25 text-warn text-xs rounded-[2px] px-3 py-2 flex flex-col gap-0.5">
                {warnings.map((w, i) => <span key={i}>{w}</span>)}
              </div>
            )}
            {invalid.length > 0 && (
              <div className="border border-danger/30 bg-dangersoft rounded-[2px] px-3 py-2 text-xs text-danger max-h-28 overflow-y-auto">
                {invalid.slice(0, 10).map((b, i) => (
                  <p key={i}>Line {b.line}: {b.reason}</p>
                ))}
                {invalid.length > 10 && <p>…and {invalid.length - 10} more</p>}
              </div>
            )}
            <div className="border border-line rounded-[2px] overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface2 text-muted">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Recipient</th>
                    <th className="text-left px-3 py-2 font-medium">Email</th>
                    <th className="text-left px-3 py-2 font-medium">Course</th>
                    <th className="text-left px-3 py-2 font-medium">Expires</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 8).map((r, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="px-3 py-2 font-medium">{r.name}</td>
                      <td className="px-3 py-2 text-muted">{r.email ?? "—"}</td>
                      <td className="px-3 py-2 text-muted">{r.course ?? "—"}</td>
                      <td className="px-3 py-2">{r.expiresAt ? formatDate(r.expiresAt) : <span className="text-ok">permanent</span>}</td>
                    </tr>
                  ))}
                  {rows.length > 8 && (
                    <tr className="border-t border-line text-muted">
                      <td colSpan={4} className="px-3 py-2">…and {rows.length - 8} more rows</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {step === 4 && result && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="size-10 bg-oksoft text-ok rounded-[2px] flex items-center justify-center shrink-0">
                <CheckCircle2 size={22} />
              </div>
              <div>
                <p className="text-sm font-semibold">{result.created.length} certificate(s) created{template ? ` from "${template.name}"` : ""}</p>
                {result.failed.length > 0 && <p className="text-xs text-danger">{result.failed.length} failed server-side</p>}
              </div>
            </div>
            <div className="border border-line rounded-[2px] overflow-x-auto max-h-44 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface2 text-muted sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Recipient</th>
                    <th className="text-left px-3 py-2 font-medium">Certificate ID</th>
                  </tr>
                </thead>
                <tbody>
                  {result.created.map((c) => (
                    <tr key={c.id} className="border-t border-line">
                      <td className="px-3 py-1.5 font-medium">{c.name}</td>
                      <td className="px-3 py-1.5 font-mono text-brand">{c.code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Card className="p-4 flex flex-col gap-2">
              <p className="text-sm font-medium flex items-center gap-2"><Download size={15} className="text-brand" /> Download all as ZIP</p>
              <p className="text-xs text-muted">One PDF per certificate plus a manifest CSV.</p>
              {zipPct !== null ? (
                <div className="flex flex-col gap-1.5">
                  <Progress value={zipPct} />
                  <p className="text-xs text-muted">Generating ZIP… {zipPct}%</p>
                </div>
              ) : (
                <Button onClick={downloadZip} className="self-start">
                  <Download size={14} /> Download ZIP ({result.created.length} PDFs)
                </Button>
              )}
            </Card>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-5 py-4 border-t border-line">
        <div className="flex items-center gap-2 text-xs text-muted">
          {step === 3 && rows && rows.length > 300 && <Badge tone="warn">Only the first 300 rows will be issued</Badge>}
        </div>
        <div className="flex gap-2">
          {step === 2 && rows !== null && <Button variant="secondary" onClick={() => { setRows(null); setInvalid([]); setFileName(null); }}>Choose another file</Button>}
          {step === 3 && (
            <>
              <Button variant="secondary" onClick={() => setStep(2)}>Back</Button>
              <Button loading={issuing} disabled={rows === null || rows.length === 0} onClick={issue}>
                Issue {rows?.length ?? 0} certificates
              </Button>
            </>
          )}
          {step === 4 && <Button onClick={onClose}>Done</Button>}
          {step <= 2 && (
            <Button variant="ghost" onClick={onClose} disabled={issuing}>
              Cancel
            </Button>
          )}
        </div>
      </div>
      {issuing && (
        <div className="px-5 pb-4 flex items-center gap-3">
          <Progress value={uploadPct} className="flex-1" />
          <span className="text-xs text-muted tabular-nums w-12 text-right">{uploadPct}%</span>
        </div>
      )}
    </Modal>
  );
}
