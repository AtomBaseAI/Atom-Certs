"use client";

import { useEffect, useState } from "react";
import { Building2, KeyRound, Palette, ShieldCheck, Trash2 } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, Input, Progress, Skeleton, useToast } from "@/components/ui";;
import { useTheme, type ThemeMode } from "@/components/theme";
import { ApiError, api } from "@/lib/client";

export default function SettingsPage() {
  const { push } = useToast();
  const { mode, setMode } = useTheme();
  const [orgName, setOrgName] = useState("");
  const [orgLoading, setOrgLoading] = useState(true);
  const [savingOrg, setSavingOrg] = useState(false);
  const [me, setMe] = useState<{ email: string; name: string; expiresAt: number } | null>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const [wipeOpen, setWipeOpen] = useState(false);
  const [wiping, setWiping] = useState(false);

  useEffect(() => {
    api<{ organizationName: string }>("/api/settings")
      .then((r) => {
        setOrgName(r.organizationName);
        setOrgLoading(false);
      })
      .catch(() => setOrgLoading(false));
    api<{ email: string; name: string; expiresAt: number }>("/api/auth/me").then(setMe).catch(() => {});
  }, []);

  async function saveOrg() {
    setSavingOrg(true);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify({ organizationName: orgName }) });
      push({ title: "Settings saved", message: "New certificates will show this organization", tone: "ok" });
    } catch (err) {
      push({ title: "Save failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setSavingOrg(false);
    }
  }

  const strength = passwordStrength(newPw);
  const strengthLabel = ["Too weak", "Weak", "Fair", "Strong", "Excellent"][strength];

  async function changePassword() {
    if (newPw !== confirmPw) {
      push({ title: "Passwords don't match", tone: "warn" });
      return;
    }
    setPwBusy(true);
    try {
      await api("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      });
      push({ title: "Password changed", message: "Use the new password next time you sign in", tone: "ok" });
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      push({ title: "Change failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setPwBusy(false);
    }
  }

  async function wipeDemo() {
    setWiping(true);
    try {
      const res = await api<{ deleted: number }>("/api/settings/wipe-demo", { method: "POST" });
      push({ title: "Sample data removed", message: `${res.deleted} demo certificate(s) deleted`, tone: "ok" });
      setWipeOpen(false);
    } catch (err) {
      push({ title: "Cleanup failed", message: err instanceof ApiError ? err.message : "", tone: "danger" });
    } finally {
      setWiping(false);
    }
  }

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted mt-0.5">Organization profile, appearance, security and data.</p>
      </header>

      {/* organization */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="size-8 bg-brandsoft text-brand rounded-[2px] flex items-center justify-center"><Building2 size={16} /></div>
          <h2 className="text-sm font-semibold">Organization</h2>
        </div>
        {orgLoading ? (
          <Skeleton className="h-9.5" />
        ) : (
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-end">
            <Input
              label="Organization name (used by the {{organization}} field)"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              containerClassName="flex-1"
            />
            <Button onClick={saveOrg} loading={savingOrg} disabled={!orgName.trim()}>Save</Button>
          </div>
        )}
      </Card>

      {/* appearance */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="size-8 bg-brandsoft text-brand rounded-[2px] flex items-center justify-center"><Palette size={16} /></div>
          <h2 className="text-sm font-semibold">Appearance</h2>
        </div>
        <div className="grid grid-cols-3 gap-2.5 max-w-md">
          {(["light", "dark", "system"] as ThemeMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`border rounded-[2px] p-3 text-xs font-medium capitalize cursor-pointer transition-colors ${
                mode === m ? "border-brand bg-brandsoft text-brand" : "border-line text-muted hover:text-fg bg-surface2"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </Card>

      {/* security */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="size-8 bg-brandsoft text-brand rounded-[2px] flex items-center justify-center"><KeyRound size={16} /></div>
          <h2 className="text-sm font-semibold">Security — change password</h2>
        </div>
        <div className="flex flex-col gap-3 max-w-md">
          <Input label="Current password" type="password" autoComplete="current-password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} />
          <div>
            <Input label="New password (min 8 chars, letters + numbers)" type="password" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            {newPw && (
              <div className="flex items-center gap-2 mt-2">
                <Progress value={(strength / 4) * 100} tone={strength <= 1 ? "danger" : strength === 2 ? "brand" : "ok"} className="flex-1" />
                <span className="text-[11px] text-muted w-16">{strengthLabel}</span>
              </div>
            )}
          </div>
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} error={confirmPw && confirmPw !== newPw ? "Passwords don't match" : null} />
          <Button
            onClick={changePassword}
            loading={pwBusy}
            disabled={!currentPw || newPw.length < 8 || newPw !== confirmPw}
            className="self-start"
          >
            Update password
          </Button>
        </div>
        <div className="flex flex-wrap gap-4 mt-5 pt-4 border-t border-line text-xs text-muted">
          <span className="flex items-center gap-1.5"><ShieldCheck size={13} className="text-ok" /> Sessions expire after 12 hours</span>
          {me && <span>Signed in as <b className="text-fg">{me.email}</b></span>}
          {me && <span>Session expires {new Date(me.expiresAt).toLocaleString()}</span>}
        </div>
      </Card>

      {/* data */}
      <Card className="p-5 border-danger/30">
        <div className="flex items-center gap-2 mb-4">
          <div className="size-8 bg-dangersoft text-danger rounded-[2px] flex items-center justify-center"><Trash2 size={16} /></div>
          <h2 className="text-sm font-semibold">Data — sample content</h2>
        </div>
        <p className="text-xs text-muted leading-relaxed max-w-xl">
          This workspace is pre-seeded with 68 demo certificates so the dashboard and analytics have data to show.
          You can remove them at any time — real certificates you issue are never touched.
        </p>
        <Button variant="danger" className="mt-3" onClick={() => setWipeOpen(true)}>
          Remove sample certificates
        </Button>
        <div className="mt-3">
          <Badge tone="neutral">Seeded admin: superadmin@atomcode.dev</Badge>
        </div>
      </Card>

      <ConfirmDialog
        open={wipeOpen}
        title="Remove all sample certificates?"
        message="Demo certificates created by the seed script will be permanently deleted. This cannot be undone."
        confirmLabel="Delete sample data"
        danger
        loading={wiping}
        onConfirm={wipeDemo}
        onClose={() => setWipeOpen(false)}
      />
    </div>
  );
}

function passwordStrength(pw: string): number {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(score, 4);
}
