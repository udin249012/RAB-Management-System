import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  GoogleAuthProvider,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { loginFormSchema, type LoginFormInput } from "@rab/shared-validation";
import { useTheme } from "@/app/providers/ThemeProvider";
import { ForgotPasswordModal } from "@/features/authentication/ForgotPasswordModal";
import { LoginVisualPanel } from "@/features/authentication/LoginVisualPanel";
import { useAuthStore } from "@/features/authentication/authStore";
import { extractApiErrorMessage } from "@/services/api/axiosClient";
import { resolveEmailByUsernameApi } from "@/services/api/authApi";
import { getFirebaseClientAuth, isFirebaseClientConfigured } from "@/services/firebase";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginPage() {
  const { theme, toggleTheme } = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);

  const authError = useAuthStore((s) => s.authError);
  const firebaseConfigured = isFirebaseClientConfigured();

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginFormInput>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      identifier: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginFormInput) => {
    if (!firebaseConfigured) {
      toast.error("Konfigurasi Firebase Client (VITE_FIREBASE_*) belum diatur.");
      return;
    }

    setSubmitting(true);
    try {
      const trimmedIdentifier = values.identifier.trim();
      const loginEmail = trimmedIdentifier.includes("@")
        ? trimmedIdentifier
        : await resolveEmailByUsernameApi(trimmedIdentifier);

      const auth = getFirebaseClientAuth();
      await setPersistence(
        auth,
        rememberSession ? browserLocalPersistence : browserSessionPersistence,
      );
      await signInWithEmailAndPassword(auth, loginEmail, values.password);
    } catch (error) {
      if (error instanceof Error && error.message.includes("invalid-credential")) {
        toast.error("Email, username, atau password administrator tidak sesuai.");
      } else {
        const apiMessage = extractApiErrorMessage(error, "");
        toast.error(
          apiMessage ||
            "Gagal login ke Firebase Authentication. Periksa kredensial dan koneksi Anda.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!firebaseConfigured) {
      toast.error("Konfigurasi Firebase Client (VITE_FIREBASE_*) belum diatur.");
      return;
    }

    setGoogleSubmitting(true);
    try {
      const auth = getFirebaseClientAuth();
      await setPersistence(
        auth,
        rememberSession ? browserLocalPersistence : browserSessionPersistence,
      );
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code.includes("popup-closed-by-user") || code.includes("cancelled-popup-request")) {
        toast.info("Login dengan Google dibatalkan.");
      } else if (code.includes("popup-blocked")) {
        toast.error("Popup browser diblokir. Izinkan popup untuk melanjutkan login Google.");
      } else if (code.includes("operation-not-allowed")) {
        toast.error("Metode login Google belum diaktifkan di Firebase Authentication.");
      } else if (code.includes("unauthorized-domain")) {
        toast.error("Domain aplikasi belum diizinkan pada Firebase Authentication.");
      } else {
        toast.error("Gagal masuk dengan Google. Pastikan akun terdaftar sebagai administrator.");
      }
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] w-full flex flex-col lg:flex-row bg-gradient-to-br from-slate-50 via-blue-50/75 to-sky-100/70 dark:from-slate-950 dark:via-[#07152e] dark:to-slate-950 text-foreground overflow-x-hidden lg:overflow-hidden">
      {/* Left 45%: Architectural Blueprint, Geometric 3D & Budget Planning Panel */}
      <LoginVisualPanel />

      {/* Right 55%: Soft Blue Gradient Canvas with Centered White Auth Surface */}
      <div className="relative flex-1 lg:w-[55%] flex flex-col justify-between px-4 py-3 sm:px-8 sm:py-4 overflow-y-auto">
        {/* Subtle Glass Accent Top Bar */}
        <header className="relative z-10 flex items-center justify-between gap-3 w-full max-w-[440px] lg:max-w-none mx-auto shrink-0">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandLogo className="h-9 w-9 shadow-sm" />
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight">RAB Management System</p>
              <p className="text-[11px] text-muted-foreground font-medium">
                Enterprise Cost Control
              </p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-3 text-xs font-medium text-slate-600 dark:text-slate-300">
            <a
              href="/"
              className="inline-flex items-center gap-1 text-primary hover:underline font-semibold"
            >
              ← Beranda
            </a>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>Portal Autentikasi Administrator</span>
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
            className="h-9 gap-1.5 rounded-xl border-slate-200/80 dark:border-border bg-white/80 dark:bg-card/75 backdrop-blur-md hover:bg-white dark:hover:bg-card text-xs shadow-sm transition-colors"
          >
            {theme === "light" ? (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-700" />
                <span>Mode Gelap</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Mode Terang</span>
              </>
            )}
          </Button>
        </header>

        {/* Vertically Centered White Surface Form Card */}
        <main className="relative z-10 w-full max-w-[430px] mx-auto my-auto py-2 sm:py-3">
          <div className="rounded-2xl bg-white dark:bg-card/95 border border-slate-200/85 dark:border-border/80 p-5 sm:p-6 shadow-[0_20px_50px_-14px_rgba(11,36,82,0.12)] dark:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.65)] space-y-4">
            {/* Heading & Corporate Subtitle */}
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/70 px-2.5 py-1 text-[11px] font-semibold text-[#0f2b5c] dark:text-blue-200 mb-0.5">
                <BrandLogo className="h-4 w-4 rounded" />
                <span>RAB Management System</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Selamat Datang Kembali
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground leading-snug">
                Masuk untuk mengelola perencanaan anggaran proyek perusahaan.
              </p>
            </div>

            {!firebaseConfigured && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Variabel <code>VITE_FIREBASE_*</code> belum dikonfigurasi pada environment.
                  Lengkapi <code>.env</code> atau aktifkan emulator lokal.
                </span>
              </div>
            )}

            {authError && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
              <div className="space-y-1">
                <Label
                  htmlFor="identifier"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Email atau Username
                </Label>
                <div className="relative">
                  <User className="h-4 w-4 text-muted-foreground absolute left-3.5 top-2.5" />
                  <Input
                    id="identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="admin atau admin@perusahaan.co.id"
                    className="h-[38px] pl-10 rounded-xl border-slate-200 dark:border-input bg-slate-50/50 dark:bg-background/60 focus:bg-white dark:focus:bg-background text-sm transition-colors"
                    {...register("identifier")}
                  />
                </div>
                {errors.identifier && (
                  <p className="text-xs text-destructive">{errors.identifier.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="password"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Password
                  </Label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-xs font-medium text-[#1d4ed8] dark:text-blue-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                  >
                    Lupa password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-muted-foreground absolute left-3.5 top-2.5" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    className="h-[38px] pl-10 pr-10 rounded-xl border-slate-200 dark:border-input bg-slate-50/50 dark:bg-background/60 focus:bg-white dark:focus:bg-background text-sm transition-colors"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2 p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-xs text-destructive">{errors.password.message}</p>
                )}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberSession}
                  onChange={(e) => setRememberSession(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-[#0f2b5c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <span className="text-xs text-muted-foreground">Ingat sesi di perangkat ini</span>
              </label>

              <Button
                type="submit"
                className="w-full h-[38px] rounded-xl font-semibold text-sm text-white bg-gradient-to-r from-[#0f2b5c] to-[#1d4ed8] hover:from-[#0b2147] hover:to-[#1e40af] shadow-sm hover:shadow-md transition-all duration-200"
                disabled={submitting || googleSubmitting}
              >
                {submitting ? "Memverifikasi Sesi..." : "Masuk"}
              </Button>
            </form>

            <div className="relative flex items-center">
              <div className="flex-1 border-t border-slate-200 dark:border-border" />
              <span className="px-3 text-[11px] font-medium text-muted-foreground">
                Atau lanjutkan dengan
              </span>
              <div className="flex-1 border-t border-slate-200 dark:border-border" />
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleGoogleSignIn}
              disabled={submitting || googleSubmitting}
              className="w-full h-[38px] rounded-xl border-slate-200 dark:border-border bg-white dark:bg-background/60 hover:bg-slate-50 dark:hover:bg-muted font-medium text-xs gap-2.5 shadow-xs transition-all duration-150"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
              >
                <path
                  d="M21.805 12.23c0-.72-.065-1.412-.185-2.078H12v3.93h5.497a4.7 4.7 0 0 1-2.038 3.084v2.562h3.3c1.93-1.778 3.046-4.396 3.046-7.498Z"
                  fill="#4285F4"
                />
                <path
                  d="M12 22c2.755 0 5.066-.914 6.755-2.472l-3.3-2.562c-.914.612-2.084.974-3.455.974-2.658 0-4.908-1.795-5.71-4.208H2.88v2.646A9.997 9.997 0 0 0 12 22Z"
                  fill="#34A853"
                />
                <path
                  d="M6.29 13.732A6.01 6.01 0 0 1 5.975 12c0-.602.104-1.186.315-1.732V7.622H2.88A9.997 9.997 0 0 0 2 12c0 1.613.386 3.14 1.08 4.378l3.21-2.646Z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 6.06c1.498 0 2.842.515 3.9 1.525l2.926-2.926C17.06 2.996 14.75 2 12 2a9.997 9.997 0 0 0-9.12 5.622l3.41 2.646C7.092 7.855 9.342 6.06 12 6.06Z"
                  fill="#EA4335"
                />
              </svg>
              <span>{googleSubmitting ? "Menghubungkan Google..." : "Masuk dengan Google"}</span>
            </Button>

            {/* System Security Information */}
            <div className="rounded-xl bg-slate-50/90 dark:bg-muted/30 border border-slate-200/70 dark:border-border/60 px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>
                Koneksi terenkripsi TLS dengan verifikasi administrator terpusat Firebase.
              </span>
            </div>
          </div>
        </main>

        {/* Bottom Copyright (Compact on mobile & subtle on desktop) */}
        <footer className="relative z-10 w-full max-w-[440px] lg:max-w-none mx-auto flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-muted-foreground pt-1">
          <span className="lg:hidden">© 2026 RAB Management System</span>
          <span className="lg:ml-auto">Hak akses terbatas khusus administrator terdaftar</span>
        </footer>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        open={forgotOpen}
        initialEmail={
          getValues("identifier").includes("@") ? getValues("identifier").trim() : ""
        }
        onClose={() => setForgotOpen(false)}
      />
    </div>
  );
}
