import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calculator,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  Lock,
  MapPin,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  BangunJakartaHsbItem,
  JabodetabekWageBenchmark,
  RegionalSshRegionSummary,
} from "@rab/shared-types";
import { useAuthStore } from "@/features/authentication/authStore";
import { priceReferencesApi } from "@/services/api/priceReferencesApi";
import { formatCurrency } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/shared/BrandLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";

const FALLBACK_JABODETABEK_UMK_2026: JabodetabekWageBenchmark[] = [
  {
    regionName: "Kota Bekasi",
    shortLabel: "Kota Bekasi",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5999443,
    dailyWageEstimate: 239978,
    sshRegulation: "Perwali Bekasi No. 28 Tahun 2025",
  },
  {
    regionName: "Kab. Bekasi",
    shortLabel: "Kab. Bekasi",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5938885,
    dailyWageEstimate: 237555,
    sshRegulation: "Kepgub Jabar 900/Kep.319-BPKAD/2025",
  },
  {
    regionName: "DKI Jakarta",
    shortLabel: "DKI Jakarta",
    province: "DKI Jakarta",
    wageType: "UMP",
    monthlyWage: 5729876,
    dailyWageEstimate: 229195,
    sshRegulation: "Pergub DKI No. 17 Tahun 2025 & Bangun Jakarta",
  },
  {
    regionName: "Kota Depok",
    shortLabel: "Kota Depok",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5522662,
    dailyWageEstimate: 220906,
    sshRegulation: "Perwali Depok No. 19 Tahun 2025",
  },
  {
    regionName: "Kota Bogor",
    shortLabel: "Kota Bogor",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5437203,
    dailyWageEstimate: 217488,
    sshRegulation: "SHS Kota Bogor TA 2026 (PPID/JDIH)",
  },
  {
    regionName: "Kota Tangerang",
    shortLabel: "Kota Tangerang",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5399406,
    dailyWageEstimate: 215976,
    sshRegulation: "Perwali Tangerang No. 9 Tahun 2025",
  },
  {
    regionName: "Kota Tangerang Selatan",
    shortLabel: "Tangsel",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5247870,
    dailyWageEstimate: 209915,
    sshRegulation: "Perwali Tangsel No. 23 Tahun 2025",
  },
  {
    regionName: "Kab. Tangerang",
    shortLabel: "Kab. Tangerang",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5210377,
    dailyWageEstimate: 208415,
    sshRegulation: "SSH Kab. Tangerang TA 2026",
  },
  {
    regionName: "Kab. Bogor",
    shortLabel: "Kab. Bogor",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5161769,
    dailyWageEstimate: 206471,
    sshRegulation: "Perbup Bogor No. 17 Tahun 2025",
  },
];

function Reveal({
  children,
  className,
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -30px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={cn(
        "transition-all duration-700 ease-out motion-reduce:transition-none",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-5 motion-reduce:opacity-100 motion-reduce:translate-y-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

const SYSTEM_MODULES = [
  {
    icon: Database,
    title: "Katalog & Harga Acuan Jabodetabek",
    description:
      "Akses langsung 14.000+ survei harga & katalog vendor Bangun Jakarta DKI, ditambah database import Excel SSH Depok, Bogor, Bekasi, dan Tangerang.",
  },
  {
    icon: Calculator,
    title: "Analisis Harga Satuan (AHSP)",
    description:
      "Susun koefisien tenaga kerja, material, dan peralatan secara otomatis, atau salin 1 klik dari 2.200+ HSP DKI 2026 mengacu SE DJBK No. 47/SE/Dk/2026.",
  },
  {
    icon: FolderKanban,
    title: "Penyusunan & Revisi RAB Proyek",
    description:
      "Pengelompokan item per divisi pekerjaan, penguncian snapshot harga saat finalisasi dokumen, serta pencatatan histori revisi terkendali.",
  },
  {
    icon: TrendingUp,
    title: "Monitoring Realisasi Anggaran",
    description:
      "Pantau realisasi belanja terhadap pagu RAB per proyek untuk mendeteksi deviasi dan potensi over-budget sejak dini.",
  },
  {
    icon: FileSpreadsheet,
    title: "Ekspor Laporan PDF & Excel",
    description:
      "Cetak dokumen RAB resmi lengkap dengan identitas perusahaan serta ekspor tabel rekapitulasi ke Excel siap arsip dan audit.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Siapkan Harga Acuan",
    description:
      "Tarik referensi material dari Bangun Jakarta DKI atau unggah Excel SSH/HSPK kota di Jabodetabek.",
  },
  {
    step: "02",
    title: "Susun Analisis AHSP",
    description:
      "Hitung harga satuan pekerjaan berbasis koefisien tenaga, bahan, dan peralatan secara konsisten.",
  },
  {
    step: "03",
    title: "Finalisasi RAB Proyek",
    description:
      "Kelompokkan divisi pekerjaan, verifikasi volume, dan kunci snapshot harga agar tidak berubah mendadak.",
  },
  {
    step: "04",
    title: "Kontrol Realisasi & Laporan",
    description:
      "Catat realisasi biaya berjalan, evaluasi selisih anggaran, dan ekspor laporan PDF/Excel.",
  },
];

export function LandingPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [umkData, setUmkData] = useState<JabodetabekWageBenchmark[]>(FALLBACK_JABODETABEK_UMK_2026);
  const [hsbData, setHsbData] = useState<BangunJakartaHsbItem[]>([]);
  const [regionalSummary, setRegionalSummary] = useState<RegionalSshRegionSummary[]>([]);
  const [loadingPublicData, setLoadingPublicData] = useState(true);

  const [compareLeft, setCompareLeft] = useState("DKI Jakarta");
  const [compareRight, setCompareRight] = useState("Kota Bekasi");

  useEffect(() => {
    let active = true;
    priceReferencesApi
      .getPublicOverview()
      .then((res) => {
        if (!active) return;
        if (res.umk2026?.length) setUmkData(res.umk2026);
        setHsbData(res.dkiHsb ?? []);
        setRegionalSummary(res.regionalSshSummary ?? []);
      })
      .catch(() => {
        // Fallback UMK 2026 remains visible even if backend is waking up
      })
      .finally(() => {
        if (active) setLoadingPublicData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const leftRegion = useMemo(
    () => umkData.find((r) => r.regionName === compareLeft) ?? umkData[2] ?? umkData[0],
    [umkData, compareLeft],
  );
  const rightRegion = useMemo(
    () => umkData.find((r) => r.regionName === compareRight) ?? umkData[0],
    [umkData, compareRight],
  );

  const maxWage = useMemo(
    () => Math.max(...umkData.map((r) => r.monthlyWage), 1),
    [umkData],
  );

  const wageDiffPercent = useMemo(() => {
    if (!leftRegion || !rightRegion || leftRegion.monthlyWage <= 0) return 0;
    return ((rightRegion.monthlyWage - leftRegion.monthlyWage) / leftRegion.monthlyWage) * 100;
  }, [leftRegion, rightRegion]);

  const regionalCountMap = useMemo(
    () => new Map(regionalSummary.map((r) => [r.regionName.toLowerCase(), r])),
    [regionalSummary],
  );

  const hsbChartData = useMemo(
    () =>
      hsbData.slice(0, 8).map((item) => ({
        ...item,
        shortName: item.name.length > 22 ? `${item.name.slice(0, 20)}…` : item.name,
      })),
    [hsbData],
  );

  const primaryActionPath = isAuthenticated ? "/dashboard" : "/login";
  const primaryActionLabel = isAuthenticated ? "Buka Dashboard" : "Masuk ke Sistem";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <BrandLogo className="h-9 w-9 shrink-0 shadow-sm" />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-foreground leading-tight truncate">
                RAB Management System
              </p>
              <p className="text-[11px] text-muted-foreground leading-tight hidden sm:block">
                Enterprise Cost Control • Jabodetabek
              </p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#perbandingan-jabodetabek" className="hover:text-primary transition-colors">
              Grafik Jabodetabek
            </a>
            <a href="#modul" className="hover:text-primary transition-colors">
              Modul Sistem
            </a>
            <a href="#alur-kerja" className="hover:text-primary transition-colors">
              Alur Kerja
            </a>
          </nav>

          <Button size="sm" asChild className="shrink-0">
            <Link to={primaryActionPath}>
              <Lock className="h-3.5 w-3.5" />
              {primaryActionLabel}
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border/60 dot-bg">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              {/* Left Copy */}
              <div className="lg:col-span-6 space-y-6">
                <div className="animate-fade-up inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50/80 dark:border-blue-900 dark:bg-blue-950/40 px-3 py-1 text-xs font-semibold text-[#0f2b5c] dark:text-blue-200">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  Portal Internal Pengendalian Biaya • Acuan 2026 Jabodetabek
                </div>

                <h1 className="animate-fade-up anim-delay-100 text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-foreground leading-[1.15]">
                  Penyusunan RAB &amp; Kontrol Anggaran Proyek Berbasis Acuan Jabodetabek
                </h1>

                <p className="animate-fade-up anim-delay-200 text-base text-muted-foreground leading-relaxed max-w-xl">
                  Kelola katalog harga satuan material, analisis AHSP terstandar, penyusunan revisi
                  RAB, hingga monitoring realisasi anggaran secara terpusat untuk 9 wilayah DKI
                  Jakarta, Bogor, Depok, Tangerang, dan Bekasi.
                </p>

                <div className="animate-fade-up anim-delay-300 flex flex-wrap items-center gap-3 pt-1">
                  <Button size="lg" asChild>
                    <Link to={primaryActionPath}>
                      {isAuthenticated ? "Masuk ke Dashboard" : "Masuk Administrator"}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <a href="#perbandingan-jabodetabek">
                      <BarChart3 className="h-4 w-4" />
                      Lihat Grafik Jabodetabek
                    </a>
                  </Button>
                </div>

                <div className="animate-fade-up anim-delay-300 grid grid-cols-3 gap-4 pt-4 border-t border-border/60 max-w-lg">
                  <div>
                    <p className="text-xl font-bold font-mono tabular-nums text-primary">9</p>
                    <p className="text-xs text-muted-foreground">Wilayah Jabodetabek</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold font-mono tabular-nums text-primary">14.000+</p>
                    <p className="text-xs text-muted-foreground">Survei Material DKI</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold font-mono tabular-nums text-primary">2.200+</p>
                    <p className="text-xs text-muted-foreground">Acuan HSP / AHSP</p>
                  </div>
                </div>
              </div>

              {/* Right Interactive Quick Comparison Card */}
              <div className="lg:col-span-6 animate-fade-up anim-delay-200">
                <Card className="border-slate-200/90 dark:border-border shadow-lg">
                  <CardHeader className="border-b border-border/60 pb-4 bg-[#0f2b5c] text-white rounded-t-lg">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base text-white flex items-center gap-2">
                          <BarChart3 className="h-4 w-4 text-amber-400" />
                          Pembanding Cepat Upah Acuan 2026
                        </CardTitle>
                        <CardDescription className="text-blue-100/80 text-xs mt-0.5">
                          Bandingkan standar UMP/UMK resmi 2026 antar kota di Jabodetabek
                        </CardDescription>
                      </div>
                      <Badge className="bg-amber-400 text-[#0f2b5c] hover:bg-amber-400 font-semibold">
                        Live 2026
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5 space-y-5">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="hero-compare-left"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Wilayah Acuan A
                        </label>
                        <Select
                          id="hero-compare-left"
                          value={compareLeft}
                          onChange={(e) => setCompareLeft(e.target.value)}
                        >
                          {umkData.map((item) => (
                            <option key={item.regionName} value={item.regionName}>
                              {item.regionName}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="hero-compare-right"
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Wilayah Pembanding B
                        </label>
                        <Select
                          id="hero-compare-right"
                          value={compareRight}
                          onChange={(e) => setCompareRight(e.target.value)}
                        >
                          {umkData.map((item) => (
                            <option key={item.regionName} value={item.regionName}>
                              {item.regionName}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    {leftRegion && rightRegion && (
                      <div className="space-y-4">
                        {/* Bar A */}
                        <div className="space-y-1.5">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-semibold text-foreground">
                              {leftRegion.regionName} ({leftRegion.wageType} 2026)
                            </span>
                            <span className="font-mono font-bold tabular-nums text-primary">
                              {formatCurrency(leftRegion.monthlyWage)}
                            </span>
                          </div>
                          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
                              style={{
                                width: `${Math.round((leftRegion.monthlyWage / maxWage) * 100)}%`,
                              }}
                            />
                          </div>
                          <p className="text-[11px] text-muted-foreground flex justify-between gap-2">
                            <span>Est. harian (÷25 HK): {formatCurrency(leftRegion.dailyWageEstimate)}/OH</span>
                            <span className="truncate">{leftRegion.sshRegulation}</span>
                          </p>
                        </div>

                        {/* Bar B */}
                        <div className="space-y-1.5">
                          <div className="flex items-baseline justify-between text-xs">
                            <span className="font-semibold text-foreground">
                              {rightRegion.regionName} ({rightRegion.wageType} 2026)
                            </span>
                            <span className="font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                              {formatCurrency(rightRegion.monthlyWage)}
                            </span>
                          </div>
                          <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-amber-500 transition-all duration-500 ease-out"
                              style={{
                                width: `${Math.round((rightRegion.monthlyWage / maxWage) * 100)}%`,
                              }}
                            />
                          </div>
                          <p className="text-[11px] text-muted-foreground flex justify-between gap-2">
                            <span>Est. harian (÷25 HK): {formatCurrency(rightRegion.dailyWageEstimate)}/OH</span>
                            <span className="truncate">{rightRegion.sshRegulation}</span>
                          </p>
                        </div>

                        <div className="rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground">
                            Selisih {rightRegion.shortLabel} terhadap {leftRegion.shortLabel}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-foreground">
                            {wageDiffPercent >= 0 ? "+" : ""}
                            {wageDiffPercent.toFixed(2)}% (
                            {wageDiffPercent >= 0 ? "+" : ""}
                            {formatCurrency(rightRegion.monthlyWage - leftRegion.monthlyWage)})
                          </span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Jabodetabek Price Comparison Charts Section */}
        <section id="perbandingan-jabodetabek" className="py-14 lg:py-20 bg-muted/25 border-b border-border/60">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <Reveal className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Data Acuan Publik Jabodetabek 2026
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Grafik Perbandingan Standar Harga &amp; Upah Wilayah Jabodetabek
              </h2>
              <p className="text-sm text-muted-foreground">
                Menampilkan perbandingan resmi UMP/UMK 2026 untuk 9 kota/kabupaten Jabodetabek
                serta tarif Harga Satuan Bangunan (HSB) per m² DKI Jakarta dari portal Bangun
                Jakarta. Data proyek RAB internal tetap terlindungi di balik autentikasi.
              </p>
            </Reveal>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Chart 1: UMK 2026 across 9 Jabodetabek regions */}
              <Reveal delayMs={80}>
                <Card className="h-full">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      Perbandingan UMP / UMK 2026 (9 Wilayah Jabodetabek)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Berlaku efektif 1 Januari 2026 — dasar acuan komponen upah tenaga kerja
                      RAB/AHSP
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <div className="h-[340px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={umkData}
                          layout="vertical"
                          margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.35} />
                          <XAxis
                            type="number"
                            domain={[4800000, 6200000]}
                            tickFormatter={(val: number) => `${(val / 1000000).toFixed(1)} jt`}
                            tick={{ fontSize: 11 }}
                          />
                          <YAxis
                            type="category"
                            dataKey="shortLabel"
                            width={102}
                            tick={{ fontSize: 11 }}
                          />
                          <Tooltip
                            formatter={(value: number) => [formatCurrency(value), "UMP/UMK 2026"]}
                            labelFormatter={(label: string) => `Wilayah: ${label}`}
                            contentStyle={{
                              borderRadius: "8px",
                              border: "1px solid hsl(var(--border))",
                              fontSize: "12px",
                            }}
                          />
                          <Bar
                            dataKey="monthlyWage"
                            radius={[0, 6, 6, 0]}
                            isAnimationActive
                            animationDuration={750}
                          >
                            {umkData.map((entry) => (
                              <Cell
                                key={entry.regionName}
                                fill={
                                  entry.regionName === "DKI Jakarta"
                                    ? "#eab308"
                                    : entry.regionName === "Kota Bekasi"
                                      ? "#0f2b5c"
                                      : "#2563eb"
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 pt-3 text-[11px] text-muted-foreground border-t border-border/50 mt-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#0f2b5c]" /> Tertinggi (Kota Bekasi)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> DKI Jakarta (UMP)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" /> Wilayah Penyangga Lainnya
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Reveal>

              {/* Chart 2: Live DKI HSB per m2 */}
              <Reveal delayMs={160}>
                <Card className="h-full">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      Harga Satuan Bangunan (HSB) per m² — DKI Jakarta 2026
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Data publik resmi Dinas Cipta Karya, Tata Ruang &amp; Pertanahan DKI (Bangun
                      Jakarta)
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    {loadingPublicData ? (
                      <div className="h-[340px] flex items-center justify-center text-xs text-muted-foreground">
                        Memuat data HSB resmi Bangun Jakarta...
                      </div>
                    ) : hsbChartData.length === 0 ? (
                      <div className="h-[340px] flex flex-col items-center justify-center text-center px-4 text-xs text-muted-foreground gap-2">
                        <Building2 className="h-8 w-8 text-muted-foreground/60" />
                        <p>
                          Data HSB publik Bangun Jakarta sedang tidak dapat dijangkau saat ini.
                          Anda tetap dapat mengakses seluruh katalog setelah masuk ke sistem.
                        </p>
                      </div>
                    ) : (
                      <div className="h-[340px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={hsbChartData}
                            layout="vertical"
                            margin={{ top: 8, right: 20, left: 10, bottom: 8 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.35} />
                            <XAxis
                              type="number"
                              tickFormatter={(val: number) => `${(val / 1000000).toFixed(1)} jt`}
                              tick={{ fontSize: 11 }}
                            />
                            <YAxis
                              type="category"
                              dataKey="shortName"
                              width={136}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip
                              formatter={(value: number) => [
                                `${formatCurrency(value)} / m²`,
                                "Tarif HSB 2026",
                              ]}
                              labelFormatter={(_label, payload) =>
                                payload?.[0]?.payload?.name ?? ""
                              }
                              contentStyle={{
                                borderRadius: "8px",
                                border: "1px solid hsl(var(--border))",
                                fontSize: "12px",
                              }}
                            />
                            <Bar
                              dataKey="pricePerM2"
                              fill="#1d4ed8"
                              radius={[0, 6, 6, 0]}
                              isAnimationActive
                              animationDuration={800}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground pt-3 border-t border-border/50 mt-2">
                      Sumber: Portal Bangun Jakarta (dcktrp.jakarta.go.id) • Di-cache otomatis untuk
                      performa cepat.
                    </p>
                  </CardContent>
                </Card>
              </Reveal>
            </div>

            {/* 9-Region Jabodetabek Regulation & SSH Coverage Table */}
            <Reveal delayMs={120}>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Ringkasan Acuan Regulasi &amp; Cakupan SSH 9 Wilayah Jabodetabek
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Daftar ketetapan acuan upah dan dokumen SSH tahun anggaran 2026 yang didukung di
                    menu Harga Acuan setelah login.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto rounded-lg border border-border/60">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                        <tr>
                          <th className="py-3 px-3">Wilayah</th>
                          <th className="py-3 px-3">Provinsi</th>
                          <th className="py-3 px-3 text-right">UMP / UMK 2026</th>
                          <th className="py-3 px-3 text-right">Est. Upah / Hari</th>
                          <th className="py-3 px-3">Dokumen Acuan SSH</th>
                          <th className="py-3 px-3 text-center">Status Data Sistem</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50 bg-background">
                        {umkData.map((row) => {
                          const sshInfo = regionalCountMap.get(row.regionName.toLowerCase());
                          const isDki = row.regionName === "DKI Jakarta";
                          return (
                            <tr key={row.regionName} className="hover:bg-muted/30">
                              <td className="py-2.5 px-3 font-medium text-foreground">
                                {row.regionName}
                              </td>
                              <td className="py-2.5 px-3 text-muted-foreground">{row.province}</td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-primary">
                                {formatCurrency(row.monthlyWage)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted-foreground">
                                {formatCurrency(row.dailyWageEstimate)}
                              </td>
                              <td className="py-2.5 px-3 text-muted-foreground">
                                {row.sshRegulation}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {isDki ? (
                                  <Badge variant="default" className="text-[11px]">
                                    Terhubung API DKI
                                  </Badge>
                                ) : sshInfo ? (
                                  <Badge variant="secondary" className="text-[11px]">
                                    {sshInfo.itemCount} item ({sshInfo.latestYear})
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-[11px]">
                                    Siap Import Excel SSH
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </Reveal>
          </div>
        </section>

        {/* Core System Modules */}
        <section id="modul" className="py-14 lg:py-20 border-b border-border/60">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <Reveal className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Kapabilitas Platform
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Modul Terintegrasi untuk Tim Teknik &amp; Keuangan
              </h2>
              <p className="text-sm text-muted-foreground">
                Seluruh proses dari penentuan harga satuan dasar hingga pelaporan realisasi
                terhubung dalam satu alur kerja yang dapat diaudit.
              </p>
            </Reveal>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {SYSTEM_MODULES.map((mod, idx) => {
                const Icon = mod.icon;
                return (
                  <Reveal key={mod.title} delayMs={idx * 70}>
                    <Card className="h-full transition-all duration-300 hover:border-primary/60 hover:shadow-md">
                      <CardHeader className="space-y-3">
                        <div className="h-10 w-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-900 flex items-center justify-center text-primary">
                          <Icon className="h-5 w-5" />
                        </div>
                        <CardTitle className="text-base">{mod.title}</CardTitle>
                        <CardDescription className="text-sm leading-relaxed">
                          {mod.description}
                        </CardDescription>
                      </CardHeader>
                    </Card>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4-Step Standardized Workflow */}
        <section id="alur-kerja" className="py-14 lg:py-20 bg-muted/25 border-b border-border/60">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <Reveal className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Alur Kerja Terstandar
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Empat Tahap Penyusunan hingga Pengendalian RAB
              </h2>
            </Reveal>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item, idx) => (
                <Reveal key={item.step} delayMs={idx * 80}>
                  <div className="h-full rounded-xl border border-border bg-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#0f2b5c] text-amber-400">
                        TAHAP {item.step}
                      </span>
                      <Layers className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <h3 className="text-base font-semibold text-foreground">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Closing Enterprise CTA */}
        <section className="bg-[#0f2b5c] text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2 max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight">
                Akses Portal Administrator RAB Management System
              </h2>
              <p className="text-sm text-blue-100/85">
                Masuk menggunakan akun administrator terdaftar untuk menyusun RAB, menyalin acuan
                HSP DKI 2026, mengelola SSH Jabodetabek, dan memantau realisasi anggaran proyek.
              </p>
            </div>
            <Button
              size="lg"
              asChild
              className="bg-amber-400 text-[#0f2b5c] hover:bg-amber-300 font-semibold shrink-0"
            >
              <Link to={primaryActionPath}>
                {primaryActionLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
            <span>
              RAB Management System • Acuan publik: Bangun Jakarta DCKTRP DKI, SE DJBK No.
              47/SE/Dk/2026, &amp; SK UMP/UMK 2026 Jabodetabek.
            </span>
          </div>
          <span>Akses khusus administrator internal</span>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
