"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Clock, FileCheck2, Percent } from "lucide-react";;
import { Badge, Card, Skeleton } from "@/components/ui";;
import { GrowthLineChart, IssuanceAreaChart, StatusDonut, TemplateBars } from "@/components/charts";
import { api, clsx } from "@/lib/client";
import { relativeTime } from "@/lib/format";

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
  activity: { ts: number; actor: string; action: string; detail: string }[];
}

const ACTION_LABEL: Record<string, string> = {
  login_success: "Signed in", login_failed: "Failed sign-in", logout: "Signed out",
  issue_single: "Certificate issued", issue_bulk: "Bulk issue", revoke: "Certificate revoked",
  restore: "Certificate restored", cert_delete: "Certificate deleted", template_create: "Template created",
  template_update: "Template updated", template_delete: "Template deleted", password_change: "Password changed",
  settings_update: "Settings updated", zip_download: "ZIP downloaded", wipe_demo: "Sample data removed",
};

export default function AnalysisPage() {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    setStats(null);
    api<Stats>(`/api/stats?days=${days}`).then(setStats).catch(() => {});
  }, [days]);

  const cumulative = useMemo(() => {
    if (!stats) return [];
    let sum = stats.totals.total - stats.range.issued;
    return stats.monthlySeries.map((m) => {
      sum += m.issued;
      return { label: m.m, total: sum };
    });
  }, [stats]);

  const revocationRate = stats && stats.totals.total > 0
    ? ((stats.totals.revoked / stats.totals.total) * 100).toFixed(1)
    : "0.0";
  const perWeek = stats ? (stats.range.issued / (stats.range.days / 7)).toFixed(1) : "0";
  const permanentShare = stats && stats.totals.total > 0
    ? Math.round((stats.totals.permanent / stats.totals.total) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Analysis</h1>
          <p className="text-sm text-muted mt-0.5">Issuance trends, revocation health and template performance.</p>
        </div>
        <div className="flex gap-1">
          {[7, 30, 90, 365].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={clsx(
                "h-8 px-3 text-xs font-medium border rounded-[2px] transition-colors cursor-pointer",
                days === d ? "bg-brand text-white border-transparent" : "border-line text-muted hover:text-fg bg-surface"
              )}
            >
              {d === 365 ? "12 months" : `${d} days`}
            </button>
          ))}
        </div>
      </header>

      {/* KPIs */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi
          loading={!stats}
          icon={<FileCheck2 size={17} />}
          label={`Issued in ${days === 365 ? "the last year" : `last ${days} days`}`}
          value={stats?.range.issued ?? 0}
          sub={stats && stats.range.prevIssued > 0 ? `previous period: ${stats.range.prevIssued}` : "no previous data"}
        />
        <Kpi loading={!stats} icon={<Percent size={17} />} tone="danger" label="Revocation rate" value={revocationRate} suffix="%" sub={`${stats?.totals.revoked ?? 0} revoked all-time`} />
        <Kpi loading={!stats} icon={<BarChart3 size={17} />} tone="brand" label="Average per week" value={perWeek} sub="within selected range" />
        <Kpi loading={!stats} icon={<Clock size={17} />} tone="ok" label="Permanent share" value={permanentShare} suffix="%" sub={`${stats?.totals.limited ?? 0} time-limited certificates`} />
      </section>

      {/* charts */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold">Issued vs revoked</h2>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" /> Issued</span>
              <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-danger" /> Revoked</span>
            </div>
          </div>
          {stats ? <IssuanceAreaChart data={stats.dailySeries} /> : <Skeleton className="h-[260px]" />}
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-2">Status distribution</h2>
          {stats ? (
            <>
              <StatusDonut data={stats.statusSplit} centerLabel="certificates" />
              <div className="flex flex-col gap-1.5 mt-1">
                {stats.statusSplit.map((s) => (
                  <div key={s.key} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-muted">
                      <span className="size-2 rounded-full" style={{ background: s.key === "valid" ? "#0c8a62" : s.key === "revoked" ? "#cf284e" : "#a86800" }} />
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

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-2">Cumulative growth (12 months)</h2>
          {stats ? <GrowthLineChart data={cumulative} /> : <Skeleton className="h-[240px]" />}
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-semibold mb-2">Certificates by template</h2>
          {stats ? <TemplateBars data={stats.byTemplate} /> : <Skeleton className="h-[240px]" />}
        </Card>
      </section>

      {/* audit timeline */}
      <Card className="p-5">
        <h2 className="text-sm font-semibold mb-3">Audit trail</h2>
        {stats ? (
          <ol className="relative flex flex-col">
            {stats.activity.length === 0 && <p className="text-xs text-muted py-4 text-center">No activity recorded yet.</p>}
            {stats.activity.map((a, i) => (
              <li key={i} className="flex gap-3 relative pb-4 last:pb-0">
                {i < stats.activity.length - 1 && <span className="absolute left-[5px] top-4 bottom-0 w-px bg-line" />}
                <span className="mt-1.5 size-2.5 rounded-full bg-brand/80 shrink-0 relative z-10" />
                <div className="flex-1 min-w-0 flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-medium">{ACTION_LABEL[a.action] ?? a.action}</span>
                  <span className="text-xs text-muted truncate flex-1 min-w-40">{a.detail}</span>
                  <Badge tone="neutral">{a.actor}</Badge>
                  <span className="text-[11px] text-muted shrink-0">{relativeTime(a.ts)}</span>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <Skeleton className="h-32" />
        )}
      </Card>
    </div>
  );
}

function Kpi({
  icon, label, value, sub, suffix, tone = "brand", loading,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  sub?: string;
  suffix?: string;
  tone?: "brand" | "ok" | "danger";
  loading?: boolean;
}) {
  return (
    <Card className="p-4 sm:p-5 flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        {loading ? (
          <Skeleton className="h-7 w-14 mt-1.5" />
        ) : (
          <p className="text-2xl font-bold tabular-nums mt-1.5">
            {value}
            {suffix && <span className="text-base text-muted font-medium">{suffix}</span>}
          </p>
        )}
        <p className="text-[11px] text-muted mt-1.5 truncate">{sub ?? ""}</p>
      </div>
      <div className={clsx(
        "size-8 shrink-0 rounded-[2px] flex items-center justify-center border",
        tone === "brand" && "bg-brandsoft text-brand border-brand/20",
        tone === "ok" && "bg-oksoft text-ok border-ok/20",
        tone === "danger" && "bg-dangersoft text-danger border-danger/20"
      )}>
        {icon}
      </div>
    </Card>
  );
}
