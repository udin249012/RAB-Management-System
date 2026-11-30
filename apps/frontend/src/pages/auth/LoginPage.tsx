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
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { loginFormSchema, type LoginFormInput } from "@rab/shared-validation";
import { useTheme } from "@/app/providers/ThemeProvider";
import { ForgotPasswordModal } from "@/features/authentication/ForgotPasswordModal";
import { useAuthStore } from "@/features/authentication/authStore";
import { getFirebaseClientAuth, isFirebaseClientConfigured } from "@/services/firebase";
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
      email: "",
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
      const auth = getFirebaseClientAuth();
      await setPersistence(
        auth,
        rememberSession ? browserLocalPersistence : browserSessionPersistence,
      );
      await signInWithEmailAndPassword(auth, values.email, values.password);
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes("invalid-credential")
          ? "Email atau password administrator tidak sesuai."
          : "Gagal login ke Firebase Authentication. Periksa kredensial dan koneksi Anda.";
      toast.error(message);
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
    <div className="relative min-h-screen w-full flex flex-col justify-between items-center p-4 sm:p-6 bg-slate-50 dark:bg-slate-950 text-foreground overflow-x-hidden overflow-y-auto">
      {/* Subtle Background Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 left-1/2 -translate-x-1/2 w-[42rem] h-[26rem] rounded-full bg-blue-500/10 blur-3xl dark:bg-blue-600/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-32 left-1/2 -translate-x-1/2 w-[38rem] h-[24rem] rounded-full bg-sky-400/10 blur-3xl dark:bg-sky-600/10"
      />

      {/* Top Header Row */}
      <header className="relative z-10 w-full max-w-5xl flex items-center justify-between gap-3 pt-2 sm:pt-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground shadow-sm flex items-center justify-center border border-primary/20">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight leading-tight">
              RAB Management System
            </p>
            <p className="text-[11px] text-muted-foreground font-medium">
              Portal Internal Perusahaan
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={toggleTheme}
          aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
          className="gap-1.5 rounded-2xl border-border hover:bg-muted"
        >
          {theme === "light" ? (
            <>
              <Moon className="h-3.5 w-3.5 text-slate-700" />
              <span className="text-xs font-medium">Mode Gelap</span>
            </>
          ) : (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-medium">Mode Terang</span>
            </>
          )}
        </Button>
      </header>

      {/* Center: Clean Centered Login Card */}
      <main className="relative z-10 w-full max-w-md mx-auto my-auto py-8">
        <div className="rounded-[24px] p-6 sm:p-8 space-y-5 bg-card text-card-foreground border border-border shadow-xl">
          <div className="text-center space-y-1">
            <div className="w-12 h-12 rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/25 flex items-center justify-center mx-auto mb-3">
              <Building2 className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              Masuk ke Sistem
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Kelola Rencana Anggaran Biaya proyek secara presisi dan terpusat.
            </p>
          </div>

          {!firebaseConfigured && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Variabel <code>VITE_FIREBASE_*</code> belum dikonfigurasi pada environment.
                Lengkapi <code>.env</code> atau aktifkan emulator lokal.
              </span>
            </div>
          )}

          {authError && (
            <div className="flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email Administrator</Label>
              <div className="relative">
                <Mail className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@perusahaan.co.id"
                  className="pl-9 rounded-[14px]"
                  {...register("email")}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  Lupa password?
                </button>
              </div>
              <div className="relative">
                <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-3" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  className="pl-9 pr-10 rounded-[14px]"
                  {...register("password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-0.5">
              <input
                type="checkbox"
                checked={rememberSession}
                onChange={(e) => setRememberSession(e.target.checked)}
                className="h-4 w-4 rounded border-input text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-xs text-muted-foreground">
                Ingat sesi di perangkat ini
              </span>
            </label>

            <Button
              type="submit"
              className="w-full h-11 rounded-[14px] font-semibold shadow-sm"
              disabled={submitting || googleSubmitting}
            >
              {submitting ? "Memverifikasi Sesi..." : "Masuk sebagai Admin"}
            </Button>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-border" />
            <span className="px-3 text-[11px] font-medium text-muted-foreground">
              Atau masuk dengan
            </span>
            <div className="flex-1 border-t border-border" />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleSignIn}
            disabled={submitting || googleSubmitting}
            className="w-full h-11 rounded-[14px] border-border hover:bg-muted font-medium gap-2.5 shadow-sm"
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

          <div className="pt-1 flex items-center justify-center gap-2 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>Koneksi Terenkripsi · Sesi Administrator Terpusat</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 w-full max-w-md text-center py-3">
        <p className="text-xs text-muted-foreground">
          © 2026 RAB Management System · Internal Enterprise Portal
        </p>
      </footer>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        open={forgotOpen}
        initialEmail={getValues("email")}
        onClose={() => setForgotOpen(false)}
      />
    </div>
  );
}
