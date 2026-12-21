"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Atom, BarChart3, FileCheck2, LayoutDashboard, LayoutTemplate, LogOut,
  Moon, Settings, Sun,
} from "lucide-react";
import { clsx } from "@/lib/client";
import { useTheme } from "@/components/theme";
import { AnimatedThemeToggler } from "@/components/magicui/animated-theme-toggler";
import { ConfirmDialog, useToast } from "@/components/ui";
import { api } from "@/lib/client";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/dashboard/certificates", label: "Certificates", icon: FileCheck2 },
  { href: "/dashboard/analysis", label: "Analysis", icon: BarChart3 },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isDark, setMode, mode } = useTheme();
  const { push } = useToast();
  const [me, setMe] = useState<{ email: string; name: string } | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    api<{ email: string; name: string }>("/api/auth/me").then(setMe).catch(() => {});
  }, []);

  async function logout() {
    setLoggingOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      push({ title: "Signed out", tone: "neutral" });
      router.push("/");
    } catch {
      router.push("/");
    }
  }

  return (
    <aside className="fixed left-0 top-0 bottom-0 w-16 lg:w-[228px] bg-surface border-r border-line flex flex-col z-40">
      {/* brand */}
      <div className="h-16 flex items-center gap-2.5 px-3 lg:px-5 border-b border-line shrink-0 overflow-hidden">
        <div className="size-9 shrink-0 bg-gradient-to-br from-brand to-brandstrong shadow-brand rounded-[2px] flex items-center justify-center text-white">
          <Atom size={20} />
        </div>
        <div className="hidden lg:block leading-tight min-w-0">
          <p className="text-sm font-bold tracking-tight">Atom Certs</p>
          <p className="text-[10px] text-muted uppercase tracking-widest">Admin console</p>
        </div>
      </div>

      {/* main nav */}
      <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2 overflow-y-auto">
        {NAV.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              className={clsx(
                "group relative flex items-center gap-3 h-10 px-3 rounded-[2px] text-sm font-medium transition-colors",
                active ? "bg-brandsoft text-brand" : "text-muted hover:text-fg hover:bg-surface2",
                "justify-center lg:justify-start"
              )}
            >
              {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] bg-brand rounded-[2px]" />}
              <Icon size={18} className="shrink-0" />
              <span className="hidden lg:inline">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* bottom: essentials */}
      <div className="px-2 pb-3 flex flex-col gap-0.5 border-t border-line pt-3">
        <Link
          href="/dashboard/settings"
          title="Settings"
          className={clsx(
            "relative flex items-center gap-3 h-10 px-3 rounded-[2px] text-sm font-medium transition-colors justify-center lg:justify-start",
            pathname.startsWith("/dashboard/settings")
              ? "bg-brandsoft text-brand"
              : "text-muted hover:text-fg hover:bg-surface2"
          )}
        >
          <Settings size={18} className="shrink-0" />
          <span className="hidden lg:inline">Settings</span>
        </Link>
        <AnimatedThemeToggler
          theme={isDark ? "dark" : "light"}
          onThemeChange={(t) => setMode(t)}
          title={`Theme: ${mode}`}
          className="flex items-center gap-3 h-10 px-3 rounded-[2px] text-sm font-medium text-muted hover:text-fg hover:bg-surface2 transition-colors justify-center lg:justify-start cursor-pointer"
        >
          {isDark ? <Sun size={18} className="shrink-0" /> : <Moon size={18} className="shrink-0" />}
          <span className="hidden lg:inline">{isDark ? "Light mode" : "Dark mode"}</span>
        </AnimatedThemeToggler>
        <button
          onClick={() => setLogoutOpen(true)}
          title="Logout"
          className="flex items-center gap-3 h-10 px-3 rounded-[2px] text-sm font-medium text-muted hover:text-danger hover:bg-dangersoft transition-colors justify-center lg:justify-start cursor-pointer"
        >
          <LogOut size={18} className="shrink-0" />
          <span className="hidden lg:inline">Logout</span>
        </button>
        {me && (
          <div className="hidden lg:flex items-center gap-2.5 mt-2 px-3 py-2.5 bg-surface2 border border-line rounded-[2px]">
            <div className="size-7 shrink-0 rounded-[2px] bg-brandsoft text-brand text-xs font-bold flex items-center justify-center">
              {me.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-medium truncate">{me.name}</p>
              <p className="text-[10px] text-muted truncate">{me.email}</p>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={logoutOpen}
        title="Sign out?"
        message="You will need to sign in again to access the admin console."
        confirmLabel="Sign out"
        loading={loggingOut}
        onConfirm={logout}
        onClose={() => setLogoutOpen(false)}
      />
    </aside>
  );
}
