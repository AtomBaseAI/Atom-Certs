import { Sidebar } from "@/components/sidebar";
import { SessionGuard } from "@/components/session-guard";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <Sidebar />
      <SessionGuard />
      {/* no top bar — pages carry their own headers */}
      <main className="ml-16 lg:ml-[228px] min-h-dvh">
        {/* full-width content, tight against the sidebar */}
        <div className="px-3 sm:px-4 lg:px-6 py-6">{children}</div>
      </main>
    </div>
  );
}
