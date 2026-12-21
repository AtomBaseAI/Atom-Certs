"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { clsx } from "@/lib/client";
import { BorderBeam } from "@/components/magicui/border-beam";

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  loading,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "soft";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 font-medium border transition-all select-none",
        "disabled:opacity-55 disabled:pointer-events-none active:scale-[0.99]",
        size === "sm" && "h-8 px-3 text-xs",
        size === "md" && "h-9.5 px-4 text-sm",
        size === "lg" && "h-11 px-5 text-[15px]",
        size === "icon" && "h-9 w-9",
        variant === "primary" &&
          "bg-brand text-white border-transparent shadow-brand hover:bg-brandstrong",
        variant === "secondary" &&
          "bg-surface text-fg border-line shadow-sm hover:bg-surface2 hover:border-linestrong",
        variant === "ghost" && "bg-transparent text-muted border-transparent hover:bg-surface2 hover:text-fg",
        variant === "soft" && "bg-brandsoft text-brand border-transparent hover:bg-brandsoft2",
        variant === "danger" && "bg-danger text-white border-transparent hover:opacity-90",
        className
      )}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={clsx(
        "inline-block size-4 rounded-full border-2 border-current border-t-transparent anim-spin shrink-0",
        className
      )}
      aria-hidden
    />
  );
}

export function Input({
  label,
  error,
  hint,
  className,
  containerClassName,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string | null;
  hint?: string;
  containerClassName?: string;
}) {
  return (
    <label className={clsx("block", containerClassName)}>
      {label && <span className="block text-xs font-medium text-muted mb-1.5">{label}</span>}
      <input
        {...props}
        className={clsx(
          "w-full h-9.5 px-3 text-sm bg-surface border rounded-[2px] text-fg placeholder:text-muted/60",
          "transition-colors focus:outline-none focus:border-brand focus:ring-2 focus:ring-brandsoft2",
          error ? "border-danger" : "border-line",
          className
        )}
      />
      {error ? (
        <span className="block text-xs text-danger mt-1">{error}</span>
      ) : hint ? (
        <span className="block text-xs text-muted mt-1">{hint}</span>
      ) : null}
    </label>
  );
}

export function Textarea({
  label,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="block text-xs font-medium text-muted mb-1.5">{label}</span>}
      <textarea
        {...props}
        className={clsx(
          "w-full px-3 py-2 text-sm bg-surface border border-line rounded-[2px] text-fg placeholder:text-muted/60",
          "transition-colors focus:outline-none focus:border-brand focus:ring-2 focus:ring-brandsoft2 resize-none",
          className
        )}
      />
    </label>
  );
}

export function Select({
  label,
  className,
  containerClassName,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; containerClassName?: string }) {
  return (
    <label className={clsx("block", containerClassName)}>
      {label && <span className="block text-xs font-medium text-muted mb-1.5">{label}</span>}
      <select
        {...props}
        className={clsx(
          "h-9.5 px-2.5 text-sm bg-surface border border-line rounded-[2px] text-fg cursor-pointer",
          "transition-colors focus:outline-none focus:border-brand focus:ring-2 focus:ring-brandsoft2",
          className
        )}
      >
        {children}
      </select>
    </label>
  );
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={clsx("bg-surface border border-line rounded-[2px] shadow-sm", className)}
    >
      {children}
    </div>
  );
}

export type Tone = "ok" | "warn" | "danger" | "neutral" | "brand";

export function Badge({
  tone = "neutral",
  dot,
  className,
  children,
}: {
  tone?: Tone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 px-2 h-6 text-xs font-medium border rounded-[2px] whitespace-nowrap",
        tone === "ok" && "bg-oksoft text-ok border-ok/25",
        tone === "warn" && "bg-warnsoft text-warn border-warn/25",
        tone === "danger" && "bg-dangersoft text-danger border-danger/25",
        tone === "brand" && "bg-brandsoft text-brand border-brand/25",
        tone === "neutral" && "bg-surface2 text-muted border-line",
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current shrink-0" />}
      {children}
    </span>
  );
}

export function Progress({
  value,
  indeterminate,
  className,
  tone = "brand",
}: {
  value?: number;
  indeterminate?: boolean;
  className?: string;
  tone?: "brand" | "ok" | "danger";
}) {
  return (
    <div className={clsx("h-1.5 w-full bg-surface3 rounded-[2px] overflow-hidden", className)}>
      {indeterminate ? (
        <div className="relative w-full h-full">
          <div
            className="absolute h-full bg-brand rounded-[2px]"
            style={{ animation: "atom-indeterminate 1.1s cubic-bezier(0.65,0.03,0.36,0.95) infinite" }}
          />
        </div>
      ) : (
        <div
          className={clsx(
            "h-full rounded-[2px] transition-[width] duration-300",
            tone === "brand" && "bg-brand",
            tone === "ok" && "bg-ok",
            tone === "danger" && "bg-danger"
          )}
          style={{ width: `${Math.min(100, Math.max(0, value ?? 0))}%` }}
        />
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton rounded-[2px]", className)} />;
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      {icon && (
        <div className="size-12 rounded-[2px] bg-brandsoft text-brand flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="text-xs text-muted mt-1 max-w-sm">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  children,
  size = "md",
  dismissable = true,
  beam,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  dismissable?: boolean;
  /** Render an animated Magic UI BorderBeam around the panel border. */
  beam?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissable) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose, dismissable]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-[3px]"
        onClick={() => dismissable && onClose()}
      />
      <div
        className={clsx(
          "relative bg-surface border border-line shadow-lg rounded-[2px] anim-scale-in w-full flex flex-col max-h-[calc(100dvh-2rem)]",
          size === "sm" && "max-w-sm",
          size === "md" && "max-w-lg",
          size === "lg" && "max-w-3xl",
          size === "xl" && "max-w-5xl"
        )}
      >
        {beam && (
          <BorderBeam size={90} duration={6} colorFrom="#7700ff" colorTo="#2fbf8f" />
        )}
        {children}
      </div>
    </div>
  );
}

export function ModalHeader({ title, subtitle, onClose }: { title: string; subtitle?: string; onClose?: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-line">
      <div>
        <h2 className="text-base font-semibold leading-tight">{title}</h2>
        {subtitle && <p className="text-xs text-muted mt-1">{subtitle}</p>}
      </div>
      {onClose && (
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </Button>
      )}
    </div>
  );
}

// ---- toasts ----

interface Toast {
  id: number;
  title: string;
  message?: string;
  tone: Tone;
}

const ToastCtx = createContext<{ push: (t: Omit<Toast, "id">) => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-4), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4500);
  }, []);

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="fixed top-4 right-4 z-[200] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="anim-fade-up relative overflow-hidden bg-surface border border-line shadow-md rounded-[2px] px-3.5 py-3"
          >
            <div className="flex items-start gap-2.5">
              <span
                className={clsx(
                  "mt-0.5 size-2 rounded-full shrink-0",
                  t.tone === "ok" && "bg-ok",
                  t.tone === "danger" && "bg-danger",
                  t.tone === "warn" && "bg-warn",
                  t.tone === "brand" && "bg-brand",
                  t.tone === "neutral" && "bg-muted"
                )}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug">{t.title}</p>
                {t.message && <p className="text-xs text-muted mt-0.5 leading-snug break-words">{t.message}</p>}
              </div>
            </div>
            <div
              className="absolute bottom-0 left-0 h-0.5 bg-brand/60"
              style={{ animation: "atom-timer 4.5s linear forwards" }}
            />
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger,
  loading,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} size="sm" dismissable={!loading}>
      <div className="p-5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {message && <p className="text-xs text-muted mt-1.5 leading-relaxed">{message}</p>}
        {children && <div className="mt-3">{children}</div>}
        <div className="flex justify-end gap-2 mt-5">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function CopyButton({ text, className, label }: { text: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className={clsx(
        "inline-flex items-center gap-1 text-xs text-muted hover:text-brand transition-colors cursor-pointer",
        className
      )}
      title="Copy"
      type="button"
    >
      {copied ? (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 8.5l3.5 3.5L13 5" /></svg>
      ) : (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3"><rect x="5.5" y="5.5" width="8" height="8" rx="0.5" /><path d="M10.5 5.5v-3a.5.5 0 00-.5-.5h-7a.5.5 0 00-.5.5v7a.5.5 0 00.5.5h3" /></svg>
      )}
      {label && <span>{copied ? "Copied" : label}</span>}
    </button>
  );
}
