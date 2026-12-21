"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { Button, Input, Modal, ModalHeader, Progress, useToast } from "@/components/ui";
import { ApiError, api, mmss } from "@/lib/client";

export function LoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { push } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!open) {
      setError(null);
      setPassword("");
      setCooldown(0);
    }
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || cooldown > 0) return;
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      push({ title: "Welcome back", message: "Signed in successfully", tone: "ok" });
      // Hard navigation (not router.push): guarantees the fresh session cookie is
      // used for the /dashboard request even inside cross-site preview iframes.
      window.location.assign("/dashboard");
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.message);
      setShake((s) => s + 1);
      if (e2.retryAfterSec) setCooldown(e2.retryAfterSec);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="sm" dismissable={!loading} beam>
      <ModalHeader
        title="Admin sign in"
        subtitle="Restricted area — administrators only"
        onClose={onClose}
      />
      <form onSubmit={submit} className="p-5 flex flex-col gap-4">
        <div key={shake} className={shake > 0 && error ? "anim-shake flex flex-col gap-4" : "flex flex-col gap-4"}>
          {error && (
            <div className="flex items-center gap-2 bg-dangersoft border border-danger/25 text-danger text-xs px-3 py-2.5 rounded-[2px]">
              <ShieldCheck size={14} className="shrink-0" />
              {error}
            </div>
          )}
          <Input
            label="Email"
            type="email"
            autoComplete="username"
            placeholder="superadmin@atomcode.dev"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
            disabled={loading}
          />
          <div className="relative">
            <Input
              label="Password"
              type={showPw ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute right-2.5 top-[30px] text-muted hover:text-fg transition-colors"
              aria-label={showPw ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>

        {cooldown > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs text-warn">
              Rate limited — retry available in {mmss(cooldown)}
            </p>
            <Progress value={100 - (cooldown / Math.max(cooldown, 1)) * 100} tone="danger" />
          </div>
        )}

        <Button type="submit" size="lg" loading={loading} disabled={cooldown > 0} className="mt-1">
          {!loading && <Lock size={15} />}
          {loading ? "Verifying…" : cooldown > 0 ? `Wait ${mmss(cooldown)}` : "Sign in"}
        </Button>

        <p className="text-[11px] text-muted leading-relaxed text-center">
          Protected by brute-force rate limiting and account lockout.
          <br />
          Seeded admin: <span className="text-fg font-medium">superadmin@atomcode.dev</span>
        </p>
      </form>
    </Modal>
  );
}
