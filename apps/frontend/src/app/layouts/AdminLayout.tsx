import { useState } from "react";
import { Outlet } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { RabAiChatbot } from "@/components/shared/RabAiChatbot";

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
          "relative flex min-h-screen flex-col transition-[padding-left] duration-300 ease-out",
          isSidebarCollapsed ? "lg:pl-[84px]" : "lg:pl-[264px]",
        )}
      >
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3 p-3 lg:pl-0">
          <Topbar onOpenMobileMenu={() => setIsMobileOpen(true)} />
          <main className="flex-1 min-w-0 rounded-2xl border border-slate-200/80 dark:border-border/80 bg-[#F8FAFC] dark:bg-slate-950/60 p-4 sm:p-6 lg:p-7">
            <div className="mx-auto w-full max-w-7xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <RabAiChatbot />
    </div>
  );
}
