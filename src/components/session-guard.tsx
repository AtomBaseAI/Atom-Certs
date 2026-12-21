"use client";

import { useEffect, useState } from "react";
import { Atom, ExternalLink, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui";

/**
 * Detects when the session cookie was blocked (e.g. browser blocking all
 * third-party cookies while the app runs inside a preview iframe) and offers
 * a first-party escape hatch instead of a redirect loop.
 */
export function SessionGuard() {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    // Only relevant when actually embedded in another site
    if (window.self === window.top) return;
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => {
        if (r.status === 401) setBlocked(true);
      })
      .catch(() => {});
  }, []);

  if (!blocked) return null;

  return (
    <div className="fixed inset-0 z-[150] bg-bg/95 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-surface border border-line shadow-lg rounded-[2px] p-6 text-center anim-scale-in">
        <div className="size-12 mx-auto bg-brandsoft text-brand rounded-[2px] flex items-center justify-center mb-3">
          <ShieldAlert size={24} />
        </div>
        <h2 className="text-base font-semibold">Session cookies are blocked</h2>
        <p className="text-xs text-muted mt-2 leading-relaxed">
          This app is running inside an embedded frame, and your browser is not
          accepting its session cookie here. Open Atom Certs in its own tab to
          sign in — everything works normally there.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center mt-5">
          <Button
            onClick={() => window.open(window.location.origin + "/dashboard", "_blank", "noopener")}
            className="pl-3 pr-3.5"
          >
            <ExternalLink size={15} /> Open in new tab
          </Button>
          <Button variant="secondary" onClick={() => window.location.assign("/")}>
            <Atom size={15} /> Back to home
          </Button>
        </div>
      </div>
    </div>
  );
}
