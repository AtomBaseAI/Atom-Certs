"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Copy, Download } from "lucide-react";
import { Badge, Button, Input, Modal, ModalHeader, Textarea, useToast } from "@/components/ui";;
import { CertRenderer } from "@/components/cert-renderer";
import { ApiError, api, clsx } from "@/lib/client";
import type { TemplateDef } from "@/lib/types";


interface Props {
  open: boolean;
  onClose: () => void;
  templates: TemplateDef[];
  presetTemplateId?: string | null;
  onIssued?: () => void;
}

export function IssueModal({ open, onClose, templates, presetTemplateId, onIssued }: Props) {
  const { push } = useToast();
  const [templateId, setTemplateId] = useState<string>(presetTemplateId ?? templates[0]?.id ?? "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [course, setCourse] = useState("");
  const [expiryMode, setExpiryMode] = useState<"permanent" | "date" | "days">("permanent");
  const [expiryDate, setExpiryDate] = useState("");
  const [expiryDays, setExpiryDays] = useState(365);
  const [submitting, setSubmitting] = useState(false);
  const [issued, setIssued] = useState<{ id: string; code: string; name: string } | null>(null);

  useEffect(() => {
    if (open) {
      setIssued(null);
      setName("");
      setEmail("");
      setCourse("");
      setExpiryMode("permanent");
      setExpiryDate("");
      setTemplateId(presetTemplateId ?? templates[0]?.id ?? "");
    }
  }, [open, presetTemplateId, templates]);

  const template = useMemo(() => templates.find((t) => t.id === templateId) ?? null, [templates, templateId]);

  const expiresAt =
    expiryMode === "permanent"
      ? null
      : expiryMode === "date" && expiryDate
        ? new Date(expiryDate + "T23:59:59").getTime()
        : expiryMode === "days"
          ? Date.now() + expiryDays * 86400000
          : null;

  const previewInvalid =
    (expiryMode === "date" && !expiryDate) ||
    (expiryMode === "days" && (!Number.isFinite(expiryDays) || expiryDays <= 0));

  async function submit() {
    if (!templateId || !name.trim() || previewInvalid) return;
    setSubmitting(true);
    try {
      const res = await api<{ cert: { id: string; code: string; recipientName: string; issuedAt: number; expiresAt: number | null } }>(
        "/api/certificates",
        {
          method: "POST",
          body: JSON.stringify({
            templateId,
            recipientName: name.trim(),
            recipientEmail: email.trim(),
            course: course.trim(),
            expiresAt,
          }),
        }
      );
      setIssued({ id: res.cert.id, code: res.cert.code, name: res.cert.recipientName });
      push({ title: "Certificate issued", message: `${res.cert.recipientName} — ${res.cert.code}`, tone: "ok" });
      onIssued?.();
    } catch (err) {
      push({ title: "Issue failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="xl" dismissable={!submitting}>
      {issued ? (
        <>
          <ModalHeader title="Certificate issued" onClose={onClose} />
          <div className="p-6 flex flex-col items-center text-center gap-4">
            <div className="size-14 rounded-[2px] bg-oksoft text-ok flex items-center justify-center">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <p className="text-sm font-semibold">{issued.name} is now certified</p>
              <p className="text-xs text-muted mt-1">Share this ID — anyone can verify it on the home page:</p>
            </div>
            <div className="flex items-center gap-2 bg-surface2 border border-line rounded-[2px] px-4 py-2.5">
              <code className="font-mono text-base font-semibold tracking-wider text-brand">{issued.code}</code>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Copy ID"
                onClick={() => {
                  navigator.clipboard?.writeText(issued.code).catch(() => {});
                  push({ title: "Copied", tone: "ok" });
                }}
              >
                <Copy size={15} />
              </Button>
            </div>
            <div className="flex gap-2 mt-1">
              <a
                href={`/api/certificates/${issued.id}/pdf?dl=1`}
                className="inline-flex items-center gap-2 h-9.5 px-4 text-sm font-medium bg-surface border border-line rounded-[2px] shadow-sm hover:bg-surface2 transition-colors"
              >
                <Download size={14} /> Download PDF
              </a>
              <Button
                variant="secondary"
                onClick={() => {
                  setIssued(null);
                  setName("");
                  setEmail("");
                }}
              >
                Issue another
              </Button>
              <Button onClick={onClose}>Done</Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <ModalHeader title="Issue certificate" subtitle="Fill in the recipient — dynamic template fields are replaced automatically" onClose={onClose} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 min-h-0 overflow-hidden">
            <div className="p-5 flex flex-col gap-3.5 overflow-y-auto border-b lg:border-b-0 lg:border-r border-line">
              <div>
                <p className="text-xs font-medium text-muted mb-1.5">Template</p>
                <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {templates.length === 0 && <p className="text-xs text-muted">No templates — create one first.</p>}
                  {templates.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setTemplateId(t.id)}
                      className={clsx(
                        "flex items-center justify-between gap-2 h-10 px-3 border rounded-[2px] text-left transition-colors cursor-pointer",
                        templateId === t.id ? "border-brand bg-brandsoft" : "border-line hover:border-linestrong"
                      )}
                    >
                      <span className="text-xs font-medium truncate">{t.name}</span>
                      <Badge tone={t.orientation === "portrait" ? "brand" : "neutral"}>{t.orientation === "portrait" ? "A4 P" : "A4 L"}</Badge>
                    </button>
                  ))}
                </div>
              </div>
              <Input label="Recipient name *" placeholder="e.g. Amelia Charlotte Reyes" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              <Input label="Recipient email (optional)" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <Textarea label="Course / program (optional)" rows={2} placeholder="e.g. Full-Stack Web Development" value={course} onChange={(e) => setCourse(e.target.value)} />

              <div>
                <p className="text-xs font-medium text-muted mb-1.5">Validity</p>
                <div className="flex gap-1.5">
                  {(
                    [
                      { k: "permanent", label: "Permanent" },
                      { k: "days", label: "Time-limited" },
                      { k: "date", label: "Until date" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.k}
                      onClick={() => setExpiryMode(m.k)}
                      className={clsx(
                        "h-8 px-3 text-xs font-medium border rounded-[2px] transition-colors cursor-pointer",
                        expiryMode === m.k ? "bg-brand text-white border-transparent" : "border-line text-muted hover:text-fg"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {expiryMode === "days" && (
                  <div className="mt-2">
                    <Input label="Valid for (days)" type="number" min={1} value={expiryDays} onChange={(e) => setExpiryDays(Number(e.target.value))} />
                  </div>
                )}
                {expiryMode === "date" && (
                  <div className="mt-2">
                    <Input label="Expires on" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} min={new Date().toISOString().slice(0, 10)} />
                  </div>
                )}
              </div>

              <Button size="lg" className="mt-auto" loading={submitting} disabled={!templateId || !name.trim() || previewInvalid} onClick={submit}>
                Issue certificate
              </Button>
            </div>
            <div className="bg-surface2 p-4 flex items-center justify-center overflow-auto max-h-[60vh] lg:max-h-none">
              {template ? (
                <CertRenderer
                  template={template}
                  data={{
                    code: "ATOM-ISSU-PREV-IEWS",
                    recipientName: name.trim() || "Recipient Name",
                    recipientEmail: email,
                    course: course || "Course / Program Name",
                    issuedAt: Date.now(),
                    expiresAt,
                    organization: "Your Organization",
                  }}
                  scale={template.orientation === "portrait" ? 0.52 : 0.44}
                  className="shadow-md"
                />
              ) : (
                <p className="text-xs text-muted">Select a template to preview</p>
              )}
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
