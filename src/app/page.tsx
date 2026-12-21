"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck, Ban, Clock, FileQuestion, LayoutDashboard, LogIn,
  Moon, Search, ShieldCheck, Sun, X,
} from "lucide-react";
import { Button, Card, Modal, Progress, useToast } from "@/components/ui";;
import { LoginModal } from "@/components/login-modal";
import { CertRenderer } from "@/components/cert-renderer";
import { useTheme } from "@/components/theme";
import { AnimatedThemeToggler } from "@/components/magicui/animated-theme-toggler";
import { HexagonPattern } from "@/components/magicui/hexagon-pattern";
import { cn } from "@/lib/utils";
import { ApiError, api, clsx } from "@/lib/client";
import { formatDate } from "@/lib/format";
import { normalizeCode } from "@/lib/cert-code";

interface VerifyTemplate {
  id: string;
  name: string;
  orientation: "portrait" | "landscape";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  background: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  elements: any[];
}

interface VerifyResponse {
  found: boolean;
  status: "valid" | "expired" | "revoked" | "not_found";
  cert?: {
    code: string;
    recipientName: string;
    course: string | null;
    issuedAt: number;
    expiresAt: number | null;
    status: string;
    revokedReason: string | null;
  };
  template?: VerifyTemplate | null;
  organization?: string;
}

type Phase = "idle" | "checking" | "done";

export default function HomePage() {
  const router = useRouter();
  const { push } = useToast();
  const { isDark, setMode } = useTheme();
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const validate = useCallback(
    async (raw: string) => {
      const normalized = normalizeCode(raw);
      if (!normalized) {
        setError("Enter a certificate ID to validate");
        inputRef.current?.focus();
        return;
      }
      setPhase("checking");
      setError(null);
      setResult(null);
      try {
        const res = await api<VerifyResponse>("/api/verify", {
          method: "POST",
          body: JSON.stringify({ code: normalized }),
        });
        setResult(res);
        setPhase("done");
        if (!res.found) push({ title: "Not found", message: `${normalized} doesn't match any certificate`, tone: "warn" });
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Verification failed");
        setPhase("done");
      }
    },
    [push]
  );

  useEffect(() => {
    // session check: admins get a direct dashboard button
    api("/api/auth/me").then(() => setLoggedIn(true)).catch(() => setLoggedIn(false));
    // deep links: /?id=CODE (QR target) and /?login=1 (auth redirect)
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("id");
    if (id) {
      setCode(id.toUpperCase());
      void validate(id);
      window.history.replaceState({}, "", "/");
    }
    if (sp.get("login") === "1") {
      setLoginOpen(true);
      window.history.replaceState({}, "", "/");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const st = result?.cert?.status;
  const statusMeta =
    st === "valid"
      ? { tone: "ok" as const, icon: <BadgeCheck size={15} />, label: "Valid certificate" }
      : st === "expired"
        ? { tone: "warn" as const, icon: <Clock size={15} />, label: "Expired certificate" }
        : st === "revoked"
          ? { tone: "danger" as const, icon: <Ban size={15} />, label: "Revoked certificate" }
          : { tone: "neutral" as const, icon: <FileQuestion size={15} />, label: "Not found" };

  return (
    <div
      className="relative min-h-dvh flex flex-col items-center justify-center px-4 py-10 overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 70% 55% at 50% -5%, var(--brand-soft-2), transparent 65%), radial-gradient(ellipse 45% 40% at 85% 100%, var(--brand-soft), transparent 70%), var(--bg)",
      }}
    >
      {/* Magic UI hexagon pattern backdrop, fading toward the bottom-right */}
      <HexagonPattern
        radius={40}
        x={-1}
        y={-1}
        className={cn(
          "-z-10 fill-brand/10 stroke-brand/10 [mask-image:linear-gradient(to_bottom_right,white,transparent,transparent)]"
        )}
      />

      {/* top-right controls — deliberately no header/footer */}
      <div className="fixed top-4 right-4 flex items-center gap-2 z-10">
        <AnimatedThemeToggler
          theme={isDark ? "dark" : "light"}
          onThemeChange={(t) => setMode(t)}
          aria-label="Toggle theme"
          title="Toggle theme"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[2px] border border-line bg-surface text-fg shadow-sm transition-all hover:border-linestrong hover:bg-surface2"
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </AnimatedThemeToggler>
        {loggedIn ? (
          <Button variant="soft" onClick={() => router.push("/dashboard")} className="pl-3 pr-3.5">
            <LayoutDashboard size={15} />
            <span className="hidden sm:inline">Dashboard</span>
          </Button>
        ) : (
          <Button variant="secondary" size="icon" onClick={() => setLoginOpen(true)} aria-label="Admin login" title="Admin login">
            <LogIn size={16} />
          </Button>
        )}
      </div>

      {/* brand + verification */}
      <main className="w-full max-w-xl flex flex-col items-center text-center">
        <div className="flex items-center gap-3 anim-fade-up">
          <div className="size-12 bg-gradient-to-br from-brand to-brandstrong/30  shadow-brand rounded-[2px] flex items-center justify-center text-white">
            <img src="/icon.png" alt="" className="size-7 object-contain" />
          </div>
          <div className="text-left">
            <h1 className="text-2xl font-bold tracking-tight leading-none">Atom Certs</h1>
            <p className="text-xs text-muted mt-1">Certificate issuing platform</p>
          </div>
        </div>

        <p className="text-sm text-muted mt-7 anim-fade-up" style={{ animationDelay: "60ms" }}>
          Enter a certificate ID to verify its authenticity.
        </p>

        <form
          className="w-full mt-3 anim-fade-up"
          style={{ animationDelay: "110ms" }}
          onSubmit={(e) => {
            e.preventDefault();
            void validate(code);
          }}
        >
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ATOM-XXXX-XXXX-XXXX"
              spellCheck={false}
              autoComplete="off"
              className={clsx(
                "w-full h-13 pl-10 pr-28 text-base font-mono tracking-wider bg-surface border rounded-[2px] shadow-sm",
                "placeholder:text-muted/50 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm",
                "focus:outline-none focus:border-brand focus:ring-4 focus:ring-brandsoft transition-all",
                error ? "border-danger" : "border-line"
              )}
            />
            {code && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear"
                className="absolute right-[104px] top-1/2 -translate-y-1/2"
                onClick={() => {
                  setCode("");
                  setResult(null);
                  setPhase("idle");
                  setError(null);
                  inputRef.current?.focus();
                }}
              >
                <X size={15} />
              </Button>
            )}
            <Button type="submit" loading={phase === "checking"} className="absolute right-2 top-1/2 -translate-y-1/2">
              {phase === "checking" ? "Validating" : "Validate"}
            </Button>
          </div>
          {phase === "checking" && <Progress indeterminate className="mt-2" />}
          {error && <p className="text-xs text-danger mt-2 text-left">{error}</p>}
        </form>

        {/* result */}
        {phase === "done" && result && (
          <div className="w-full mt-5 anim-fade-up" key={result.cert?.code ?? "none"}>
            {result.found && result.cert ? (
              <Card className="text-left overflow-hidden">
                <div
                  className={clsx(
                    "flex items-center gap-2 px-5 py-3 border-b",
                    st === "valid" && "bg-oksoft border-ok/20 text-ok",
                    st === "expired" && "bg-warnsoft border-warn/20 text-warn",
                    st === "revoked" && "bg-dangersoft border-danger/20 text-danger"
                  )}
                >
                  {statusMeta.icon}
                  <span className="text-sm font-semibold">{statusMeta.label}</span>
                  <span className="ml-auto font-mono text-xs opacity-75">{result.cert.code}</span>
                </div>
                <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  <Field label="Recipient" value={result.cert.recipientName} strong />
                  <Field label="Course / program" value={result.cert.course ?? "—"} />
                  <Field label="Issued on" value={formatDate(result.cert.issuedAt)} />
                  <Field
                    label="Expires"
                    value={result.cert.expiresAt ? formatDate(result.cert.expiresAt) : "Never — permanent"}
                  />
                  <Field label="Issued by" value={result.organization ?? "Atom Certs"} />
                  {result.cert.status === "revoked" && result.cert.revokedReason && (
                    <Field label="Revocation reason" value={result.cert.revokedReason} />
                  )}
                </div>
                {result.template && (
                  <div className="px-5 pb-4 flex items-center justify-between gap-3">
                    <p className="text-xs text-muted flex items-center gap-1.5">
                      <ShieldCheck size={13} className="text-ok" />
                      Design verified against the issuing template
                    </p>
                    <Button variant="soft" size="sm" onClick={() => setPreviewOpen(true)}>
                      View certificate
                    </Button>
                  </div>
                )}
              </Card>
            ) : (
              <Card className="px-5 py-4 flex items-center gap-3 text-left">
                <div className="size-9 bg-surface2 border border-line rounded-[2px] flex items-center justify-center text-muted shrink-0">
                  <FileQuestion size={18} />
                </div>
                <div>
                  <p className="text-sm font-medium">No certificate found</p>
                  <p className="text-xs text-muted mt-0.5">
                    This ID doesn&apos;t match any issued certificate. Double-check it and try again.
                  </p>
                </div>
              </Card>
            )}
          </div>
        )}
      </main>

      <p className="fixed bottom-4 left-0 right-0 text-center text-[11px] text-muted/80 flex items-center justify-center gap-1.5">
        <ShieldCheck size={12} />
        Every certificate carries a verifiable ID and QR code
      </p>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />

      {/* full certificate preview */}
      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} size="lg">
        {result?.template && result.cert && (
          <div className="p-4 overflow-auto">
            <CertRenderer
              template={result.template}
              data={{
                code: result.cert.code,
                recipientName: result.cert.recipientName,
                course: result.cert.course,
                issuedAt: result.cert.issuedAt,
                expiresAt: result.cert.expiresAt,
                organization: result.organization,
              }}
              scale={result.template.orientation === "portrait" ? 0.62 : 0.8}
              className="mx-auto shadow-md"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted">{label}</p>
      <p className={clsx("mt-0.5 leading-snug", strong ? "font-semibold text-[15px]" : "text-fg/90")}>{value}</p>
    </div>
  );
}
