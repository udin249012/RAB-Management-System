import { useState } from "react";
import { Outlet } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";

export function AdminLayout() {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  return (
    <div className="relative min-h-screen bg-slate-100/85 dark:bg-slate-950 text-foreground">
      <Sidebar
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
        collapsed={isSidebarCollapsed}
        onCollapsedChange={setIsSidebarCollapsed}
      />

      <div
        className={cn(
          "relative flex min-h-screen flex-col transition-[padding-left] duration-400 ease-glass-panel",
          isSidebarCollapsed ? "lg:pl-[84px]" : "lg:pl-[264px]",
        )}
      >
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3 p-3 lg:pl-0">
          <Topbar onOpenMobileMenu={() => setIsMobileOpen(true)} />
          <main className="flex-1 min-w-0 rounded-2xl border border-slate-200/85 dark:border-border/80 bg-white dark:bg-card p-4 sm:p-6 lg:p-8 shadow-xs">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
