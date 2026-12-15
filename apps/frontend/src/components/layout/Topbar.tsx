import { signOut } from "firebase/auth";
import { LogOut, Menu, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "@/app/providers/ThemeProvider";
import { useAuthStore } from "@/features/authentication/authStore";
import { getFirebaseClientAuth, isFirebaseClientConfigured } from "@/services/firebase";
import { Button } from "@/components/ui/button";
import { Breadcrumb } from "./Breadcrumb";

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export function Topbar({ onOpenMobileMenu }: TopbarProps) {
  const { theme, toggleTheme } = useTheme();
  const admin = useAuthStore((s) => s.admin);

  const handleLogout = async () => {
    try {
      if (isFirebaseClientConfigured()) {
        await signOut(getFirebaseClientAuth());
      }
      toast.success("Anda telah keluar dari sistem.");
    } catch {
      toast.error("Gagal melakukan logout.");
    }
  };

  return (
    <div className="sticky top-3 z-20">
      <header className="flex h-16 items-center justify-between gap-4 rounded-2xl border border-slate-200/85 dark:border-border/80 bg-white dark:bg-card px-4 text-foreground shadow-xs sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="Buka menu navigasi"
            className="lg:hidden shrink-0 rounded-xl hover:bg-slate-100 dark:hover:bg-muted"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Breadcrumb />
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label="Ubah tema tampilan"
            title={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
            className="rounded-xl border-slate-200/85 dark:border-border/70 bg-slate-50/70 dark:bg-muted/40 hover:bg-slate-100 dark:hover:bg-muted"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </Button>

          {admin && (
            <div className="hidden md:flex items-center gap-2.5 rounded-xl border border-slate-200/85 dark:border-border/70 bg-slate-50/70 dark:bg-muted/40 py-1.5 pl-1.5 pr-3">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f2b5c] text-xs font-bold text-white"
                aria-hidden="true"
              >
                {(admin.displayName || admin.email || "A").trim().charAt(0).toUpperCase()}
              </span>
              <div className="text-left leading-tight">
                <p className="text-xs font-semibold">{admin.displayName}</p>
                <p className="text-[11px] text-muted-foreground">{admin.email}</p>
              </div>
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="gap-1.5 rounded-xl border-slate-200/85 dark:border-border/70 bg-slate-50/70 dark:bg-muted/40 hover:bg-slate-100 dark:hover:bg-muted"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Keluar</span>
          </Button>
        </div>
      </header>
    </div>
  );
}
