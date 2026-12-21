"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BadgeCheck, Ban, Clock, FileCheck2, LayoutTemplate } from "lucide-react";;



import { Badge, Card, Skeleton } from "@/components/ui";
import { IssuanceAreaChart, StatusDonut, TemplateBars } from "@/components/charts";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { AnimatedCircularProgressBar } from "@/components/magicui/animated-circular-progress-bar";
import { api, clsx } from "@/lib/client";
import { formatDate, relativeTime } from "@/lib/format";

interface Stats {
  totals: {
    total: number; valid: number; revoked: number; expired: number;
    expiringSoon: number; permanent: number; limited: number; templates: number;
  };
  range: { days: number; issued: number; prevIssued: number };
  dailySeries: { date: string; issued: number; revoked: number }[];
  monthlySeries: { m: string; issued: number }[];
  byTemplate: { name: string; orientation: string; count: number }[];
  statusSplit: { name: string; value: number; key: string }[];
  recent: {
    id: string; code: string; recipientName: string; course: string | null;
    issuedAt: number; expiresAt: number | null; status: string; templateName: string | null;
  }[];
  activity: { ts: number; actor: string; action: string; detail: string }[];
}

const ACTION_LABEL: Record<string, string> = {
  login_success: "Signed in",
  login_failed: "Failed sign-in",
  logout: "Signed out",
  issue_single: "Certificate issued",
  issue_bulk: "Bulk issue",
  revoke: "Certificate revoked",
  restore: "Certificate restored",
  cert_delete: "Certificate deleted",
  template_create: "Template created",
  template_update: "Template updated",
  template_delete: "Template deleted",
  password_change: "Password changed",
  settings_update: "Settings updated",
  zip_download: "ZIP downloaded",
  wipe_demo: "Sample data removed",
};

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    api<Stats>("/api/stats?days=30").then(setStats).catch(() => {});
  }, []);

  const delta =
    stats && stats.range.prevIssued > 0
      ? Math.round(((stats.range.issued - stats.range.prevIssued) / stats.range.prevIssued) * 100)
      : stats && stats.range.issued > 0
        ? 100
        : 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">Overview of the last 30 days</p>
        </div>
        {/* {stats && (
          <div className="hidden md:flex items-center gap-3">
            <AnimatedCircularProgressBar
              value={
                stats.totals.total
                  ? Math.round((stats.totals.valid / stats.totals.total) * 100)
                  : 0
              }
              gaugePrimaryColor="var(--ok)"
              gaugeSecondaryColor="var(--line)"
              className="size-16 text-sm font-semibold"
            />
            <div className="text-xs leading-snug">
              <p className="font-semibold text-fg text-sm">Validity rate</p>
              <p className="text-muted">
                {stats.totals.valid} valid of {stats.totals.total} issued
              </p>
            </div>
          </div>
        )} */}
        <Link
          href="/dashboard/certificates?issue=1"
          className="inline-flex items-center gap-2 h-9.5 px-4 text-sm font-medium bg-brand text-white shadow-brand hover:bg-brandstrong border border-transparent rounded-[2px] transition-colors"
        >
          <FileCheck2 size={15} /> Issue certificate
        </Link>
      </header>

      {/* stat cards */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          loading={!stats}
          icon={<FileCheck2 size={18} />}
          label="Total issued"
          value={stats?.totals.total}
          sub={
            stats ? (
              <span className={clsx("inline-flex items-center gap-1 font-medium", delta >= 0 ? "text-ok" : "text-danger")}>
                {delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {delta >= 0 ? "+" : ""}
                {delta}% vs previous 30d
              </span>
            ) : null
          }
        />
        <StatCard loading={!stats} icon={<BadgeCheck size={18} />} tone="ok" label="Valid & active" value={stats?.totals.valid} sub={`${stats?.totals.permanent ?? 0} permanent · ${stats?.totals.limited ?? 0} time-limited`} />
        <StatCard loading={!stats} icon={<Ban size={18} />} tone="danger" label="Revoked" value={stats?.totals.revoked} sub={stats ? `${stats.totals.total ? Math.round((stats.totals.revoked / stats.totals.total) * 100) : 0}% of all issued` : ""} />
        <StatCard loading={!stats} icon={<Clock size={18} />} tone="warn" label="Expiring ≤ 30 days" value={stats?.totals.expiringSoon} sub={`${stats?.totals.expired ?? 0} already expired`} />
      </section>

      {/* charts */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Issuance — last 30 days</h2>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" /> Issued</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-danger" /> Revoked</span>
            </div>
          </div>
          {stats ? <IssuanceAreaChart data={stats.dailySeries} /> : <Skeleton className="h-[260px]" />}
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-2">Status breakdown</h2>
          {stats ? (
            <>
              <StatusDonut data={stats.statusSplit} centerLabel="total issued" />
              <div className="flex flex-col gap-1.5 mt-1">
                {stats.statusSplit.map((s) => (
                  <div key={s.key} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <span
                        className="size-2 rounded-full"
                        style={{ background: s.key === "valid" ? "#0c8a62" : s.key === "revoked" ? "#cf284e" : "#a86800" }}
                      />
                      {s.name}
                    </span>
                    <span className="font-medium tabular-nums">{s.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Skeleton className="h-[220px]" />
          )}
        </Card>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Certificates by template</h2>
            <LayoutTemplate size={15} className="text-muted" />
          </div>
          {stats ? <TemplateBars data={stats.byTemplate} /> : <Skeleton className="h-[240px]" />}
        </Card>

        <Card className="xl:col-span-2 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent certificates</h2>
            <Link href="/dashboard/certificates" className="text-xs text-brand hover:underline">
              View all →
            </Link>
          </div>
          {stats ? (
            <ul className="flex flex-col divide-y divide-line">
              {stats.recent.length === 0 && <p className="text-xs text-muted py-6 text-center">Nothing issued yet.</p>}
              {stats.recent.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{c.recipientName}</p>
                    <p className="text-[11px] text-muted truncate">
                      {c.course ?? "—"} · {c.templateName ?? "deleted template"}
                    </p>
                  </div>
                  <code className="text-[11px] font-mono text-muted hidden md:block">{c.code}</code>
                  <span className="text-[11px] text-muted w-20 text-right hidden sm:block" title={formatDate(c.issuedAt)}>
                    {relativeTime(c.issuedAt)}
                  </span>
                  <StatusBadge status={c.status} expiresAt={c.expiresAt} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col gap-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          )}
        </Card>
      </section>

      {/* activity */}
      <Card className="p-5">
        <h2 className="text-sm font-semibold mb-3">Recent activity</h2>
        {stats ? (
          <ol className="flex flex-col gap-0.5">
            {stats.activity.length === 0 && <p className="text-xs text-muted py-4 text-center">No activity yet.</p>}
            {stats.activity.map((a, i) => (
              <li key={i} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="size-1.5 rounded-full bg-brand/70 shrink-0" />
                <span className="font-medium w-44 shrink-0">{ACTION_LABEL[a.action] ?? a.action}</span>
                <span className="text-muted truncate flex-1 text-xs">{a.detail}</span>
                <span className="text-[11px] text-muted shrink-0">{relativeTime(a.ts)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <Skeleton className="h-24" />
        )}
      </Card>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  sub,
  tone = "brand",
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value?: number;
  sub?: React.ReactNode;
  tone?: "brand" | "ok" | "danger" | "warn";
  loading?: boolean;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted">{label}</p>
          {loading ? (
            <Skeleton className="h-8 w-16 mt-1.5" />
          ) : (
            <p className="text-[28px] leading-none font-bold mt-1.5">
              <NumberTicker value={value ?? 0} className="text-fg text-[28px]" />
            </p>
          )}
          <p className="text-[11px] text-muted mt-2 truncate">{sub ?? ""}</p>
        </div>
        <div
          className={clsx(
            "size-9 shrink-0 rounded-[2px] flex items-center justify-center border",
            tone === "brand" && "bg-brandsoft text-brand border-brand/20",
            tone === "ok" && "bg-oksoft text-ok border-ok/20",
            tone === "danger" && "bg-dangersoft text-danger border-danger/20",
            tone === "warn" && "bg-warnsoft text-warn border-warn/20"
          )}
        >
          {icon}
        </div>
      </div>
    </Card>
  );
}

export function StatusBadge({ status, expiresAt }: { status: string; expiresAt: number | null }) {
  if (status === "revoked") return <Badge tone="danger" dot>Revoked</Badge>;
  const expired = expiresAt !== null && expiresAt < Date.now();
  if (expired) return <Badge tone="warn" dot>Expired</Badge>;
  const soon = expiresAt !== null && expiresAt < Date.now() + 30 * 86400000;
  if (soon) return <Badge tone="warn" dot>Expiring</Badge>;
  return <Badge tone="ok" dot>Valid</Badge>;
}
