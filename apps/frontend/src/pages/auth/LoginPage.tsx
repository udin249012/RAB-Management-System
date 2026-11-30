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
import { Construction3DCanvas } from "@/features/authentication/Construction3DCanvas";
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
  const [hudVisible, setHudVisible] = useState(true);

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
    <div className="relative min-h-screen w-full overflow-x-hidden overflow-y-auto select-none flex flex-col justify-between">
      {/* Interactive 3D Three.js Construction Site Canvas & Studio Background */}
      <Construction3DCanvas showHud={hudVisible} onToggleHud={setHudVisible} />

      {/* Main Content Overlay: Hero & Login Card */}
      <div
        className={`relative z-10 w-full min-h-screen flex flex-col justify-between p-4 sm:p-6 lg:p-8 pt-20 pb-24 transition-all duration-300 pointer-events-none ${
          hudVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
        }`}
      >
        {/* Top Header Row with System Title and Theme Toggle */}
        <div className="w-full max-w-7xl mx-auto flex items-center justify-between gap-3 pointer-events-auto">
          <div className="hud-glass rounded-2xl px-3.5 py-2 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-primary text-primary-foreground shadow-md flex items-center justify-center border border-blue-400/40">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-white leading-tight">
                RAB Management System
              </p>
              <p className="text-[11px] text-sky-200/80 font-medium">Portal Internal Perusahaan</p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Aktifkan mode gelap" : "Aktifkan mode terang"}
            className="hud-glass text-white border-white/20 hover:bg-white/15 rounded-xl gap-1.5"
          >
            {theme === "light" ? (
              <>
                <Moon className="h-3.5 w-3.5 text-amber-300" />
                <span className="text-xs">Mode Gelap</span>
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span className="text-xs">Mode Terang</span>
              </>
            )}
          </Button>
        </div>

        {/* Center Grid: Left Hero Branding + Right High-Contrast Frosted Login Card */}
        <div className="w-full max-w-7xl mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center py-6">
          {/* Left Column: Cost Engineering Hero (Desktop) */}
          <div className="lg:col-span-7 xl:col-span-7 space-y-5 pointer-events-auto">
            <div className="hud-glass rounded-3xl p-6 sm:p-8 max-w-xl space-y-3.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-amber-500/20 text-amber-300 border border-amber-400/30">
                Cost Engineering &amp; Project Control
              </span>
              <h2 className="text-2xl sm:text-3xl xl:text-4xl font-bold tracking-tight text-white leading-snug">
                Kelola Rencana Anggaran Biaya proyek secara presisi dan terpusat.
              </h2>
              <p className="text-xs sm:text-sm text-sky-100/85 leading-relaxed">
                Pantau struktur BoQ, validasi harga satuan AHSP, dan kontrol realisasi konstruksi
                dalam satu panel administrator yang aman dan terintegrasi real-time.
              </p>

              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5">
                  <p className="text-xs font-semibold text-white">Struktur BoQ</p>
                  <p className="text-[10px] text-sky-200/80 mt-0.5">Estimasi &amp; volume</p>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5">
                  <p className="text-xs font-semibold text-white">Kontrol Biaya</p>
                  <p className="text-[10px] text-sky-200/80 mt-0.5">Realisasi &amp; deviasi</p>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5">
                  <p className="text-xs font-semibold text-white">Akses Terverifikasi</p>
                  <p className="text-[10px] text-sky-200/80 mt-0.5">Keamanan admin</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: High-Contrast Frosted Login Card */}
          <div className="lg:col-span-5 xl:col-span-5 w-full max-w-md mx-auto pointer-events-auto">
            <div className="rounded-[28px] p-6 sm:p-8 space-y-5 bg-white/95 text-slate-900 shadow-2xl backdrop-blur-2xl border border-white/50 dark:bg-slate-900/90 dark:text-slate-100 dark:border-white/15">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Masuk ke Sistem
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                  Masuk menggunakan akun administrator perusahaan yang terdaftar.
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
                  <Label htmlFor="email" className="text-slate-800 dark:text-slate-200 font-medium">
                    Email Administrator
                  </Label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="admin@perusahaan.co.id"
                      className="pl-9 rounded-[14px] border-slate-200 bg-white/80 dark:border-slate-700 dark:bg-slate-800/80"
                      {...register("email")}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-xs text-destructive">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="password"
                      className="text-slate-800 dark:text-slate-200 font-medium"
                    >
                      Password
                    </Label>
                    <button
                      type="button"
                      onClick={() => setForgotOpen(true)}
                      className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                    >
                      Lupa password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Masukkan password"
                      className="pl-9 pr-10 rounded-[14px] border-slate-200 bg-white/80 dark:border-slate-700 dark:bg-slate-800/80"
                      {...register("password")}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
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
                    className="h-4 w-4 rounded border-slate-300 text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    Ingat sesi di perangkat ini
                  </span>
                </label>

                <Button
                  type="submit"
                  className="w-full h-11 rounded-[14px] font-semibold shadow-md bg-blue-600 hover:bg-blue-700 text-white"
                  disabled={submitting || googleSubmitting}
                >
                  {submitting ? "Memverifikasi Sesi..." : "Masuk sebagai Admin"}
                </Button>
              </form>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-700" />
                <span className="px-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Atau masuk dengan
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-700" />
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleGoogleSignIn}
                disabled={submitting || googleSubmitting}
                className="w-full h-11 rounded-[14px] border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium hover:bg-slate-50 dark:hover:bg-slate-700 gap-2.5 shadow-sm"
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

              <div className="pt-1 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>Koneksi Terenkripsi · Sesi Administrator Terpusat</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Note */}
        <div className="w-full max-w-7xl mx-auto flex items-center justify-between text-[11px] text-sky-200/70 pointer-events-auto">
          <span>© 2026 RAB Management System · Portal Internal Perusahaan</span>
          <span className="hidden sm:inline">Clean Blue Studio 3D Architectural Engine</span>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal
        open={forgotOpen}
        initialEmail={getValues("email")}
        onClose={() => setForgotOpen(false)}
      />
    </div>
  );
}
