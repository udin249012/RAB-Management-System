import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calculator,
  CheckCircle2,
  Layers,
  Lock,
  MapPin,
  Package,
  Search,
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
  BangunJakartaCatalogItem,
  BangunJakartaHsbItem,
  BangunJakartaHspItem,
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
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type PriceCategoryFilter = "ALL" | "UPAH" | "MATERIAL" | "HSP";

interface PriceTableRow {
  id: string;
  code: string;
  category: "UPAH" | "MATERIAL" | "HSP";
  name: string;
  spec: string;
  unit: string;
  dkiBasePrice: number;
  regionalEstimatePrice: number;
}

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

// Official Bangun Jakarta SE DJBK 47/2026 baseline labor rates (DKI Jakarta)
const DKI_LABOR_BASELINES = [
  {
    code: "L.01",
    name: "Pekerja / Helper Konstruksi",
    spec: "Tenaga kerja lapangan standar 8 jam kerja (SE DJBK 47/2026)",
    unit: "OH",
    dkiPrice: 215870,
  },
  {
    code: "L.02",
    name: "Tukang (Batu / Kayu / Besi / Cat)",
    spec: "Tenaga ahli terampil konstruksi gedung & sipil",
    unit: "OH",
    dkiPrice: 227095,
  },
  {
    code: "L.03",
    name: "Kepala Tukang",
    spec: "Koordinator teknis kelompok tukang lapangan",
    unit: "OH",
    dkiPrice: 246796,
  },
  {
    code: "L.04",
    name: "Mandor Lapangan",
    spec: "Pengawas harian produktivitas & keselamatan kerja",
    unit: "OH",
    dkiPrice: 261222,
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Pilih Acuan Harga",
    description:
      "Tarik 14.000+ material DKI dari Bangun Jakarta atau impor Excel SSH Depok, Bogor, Bekasi, dan Tangerang.",
  },
  {
    step: "02",
    title: "Susun Analisis AHSP",
    description:
      "Salin 1 klik dari 2.200+ HSP DKI 2026 lengkap dengan koefisien tenaga, bahan, dan peralatan.",
  },
  {
    step: "03",
    title: "Finalisasi RAB Proyek",
    description:
      "Kelompokkan pekerjaan per divisi, kunci snapshot harga final, dan kelola histori revisi.",
  },
  {
    step: "04",
    title: "Monitoring & Ekspor",
    description:
      "Pantau realisasi terhadap pagu anggaran dan ekspor dokumen RAB resmi ke PDF & Excel.",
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
      { threshold: 0.1, rootMargin: "0px 0px -24px 0px" },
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
        visible
          ? "opacity-100 translate-y-0"
          : "opacity-0 translate-y-5 motion-reduce:opacity-100 motion-reduce:translate-y-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function LandingPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [umkData, setUmkData] = useState<JabodetabekWageBenchmark[]>(FALLBACK_JABODETABEK_UMK_2026);
  const [hsbData, setHsbData] = useState<BangunJakartaHsbItem[]>([]);
  const [sampleMaterials, setSampleMaterials] = useState<BangunJakartaCatalogItem[]>([]);
  const [sampleHsp, setSampleHsp] = useState<BangunJakartaHspItem[]>([]);
  const [regionalSummary, setRegionalSummary] = useState<RegionalSshRegionSummary[]>([]);
  const [loadingPublicData, setLoadingPublicData] = useState(true);

  // SarjanaTeknik-inspired Region Selector
  const [selectedProvince, setSelectedProvince] = useState<string>("ALL");
  const [selectedRegionName, setSelectedRegionName] = useState<string>("DKI Jakarta");
  const [categoryFilter, setCategoryFilter] = useState<PriceCategoryFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const kpiSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    priceReferencesApi
      .getPublicOverview()
      .then((res) => {
        if (!active) return;
        if (res.umk2026?.length) setUmkData(res.umk2026);
        setHsbData(res.dkiHsb ?? []);
        setSampleMaterials(res.sampleMaterials ?? []);
        setSampleHsp(res.sampleHsp ?? []);
        setRegionalSummary(res.regionalSshSummary ?? []);
      })
      .catch(() => {
        // Fallback UMK 2026 remains available
      })
      .finally(() => {
        if (active) setLoadingPublicData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const provinceOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of umkData) {
      counts.set(r.province, (counts.get(r.province) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([province, count]) => ({ province, count }));
  }, [umkData]);

  const filteredRegions = useMemo(() => {
    if (selectedProvince === "ALL") return umkData;
    return umkData.filter((r) => r.province === selectedProvince);
  }, [umkData, selectedProvince]);

  const selectedRegion = useMemo(
    () =>
      umkData.find((r) => r.regionName === selectedRegionName) ??
      filteredRegions[0] ??
      umkData[0],
    [umkData, filteredRegions, selectedRegionName],
  );

  const dkiBaseline = useMemo(
    () => umkData.find((r) => r.regionName === "DKI Jakarta") ?? umkData[2] ?? umkData[0],
    [umkData],
  );

  const wageRatio = useMemo(() => {
    if (!selectedRegion || !dkiBaseline || dkiBaseline.monthlyWage <= 0) return 1;
    return selectedRegion.monthlyWage / dkiBaseline.monthlyWage;
  }, [selectedRegion, dkiBaseline]);

  const wageDeltaPercent = (wageRatio - 1) * 100;

  const regionalCountMap = useMemo(
    () => new Map(regionalSummary.map((r) => [r.regionName.toLowerCase(), r])),
    [regionalSummary],
  );

  const selectedRegionSsh = selectedRegion
    ? regionalCountMap.get(selectedRegion.regionName.toLowerCase())
    : undefined;

  // Unified price table rows (Upah + Material DKI + HSP DKI)
  const allTableRows = useMemo<PriceTableRow[]>(() => {
    const laborRows: PriceTableRow[] = DKI_LABOR_BASELINES.map((item) => ({
      id: `uph-${item.code}`,
      code: item.code,
      category: "UPAH",
      name: item.name,
      spec: item.spec,
      unit: item.unit,
      dkiBasePrice: item.dkiPrice,
      regionalEstimatePrice: Math.round(item.dkiPrice * wageRatio),
    }));

    const materialRows: PriceTableRow[] = sampleMaterials.map((item) => ({
      id: `mat-${item.id}`,
      code: `BJ-${item.id}`,
      category: "MATERIAL",
      name: item.name,
      spec: [
        item.brand ? `Merek: ${item.brand}` : null,
        item.subCategory || item.category,
        item.region ? `Survei ${item.region}` : "Bangun Jakarta 2026",
      ]
        .filter(Boolean)
        .join(" • "),
      unit: item.unit,
      dkiBasePrice: item.unitPrice,
      regionalEstimatePrice: Math.round(item.unitPrice * wageRatio),
    }));

    const hspRows: PriceTableRow[] = sampleHsp.map((item) => ({
      id: `hsp-${item.id}`,
      code: `HSP-${item.id}`,
      category: "HSP",
      name: item.name,
      spec: `${item.categoryName} • ${item.reference} (Profit ${item.profitPercent}%)`,
      unit: item.unit,
      dkiBasePrice: item.totalPrice,
      regionalEstimatePrice: Math.round(item.totalPrice * wageRatio),
    }));

    return [...laborRows, ...materialRows, ...hspRows];
  }, [sampleMaterials, sampleHsp, wageRatio]);

  const countsByCategory = useMemo(
    () => ({
      ALL: allTableRows.length,
      UPAH: allTableRows.filter((r) => r.category === "UPAH").length,
      MATERIAL: allTableRows.filter((r) => r.category === "MATERIAL").length,
      HSP: allTableRows.filter((r) => r.category === "HSP").length,
    }),
    [allTableRows],
  );

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTableRows.filter((row) => {
      if (categoryFilter !== "ALL" && row.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.spec.toLowerCase().includes(q) ||
        row.unit.toLowerCase().includes(q)
      );
    });
  }, [allTableRows, categoryFilter, searchQuery]);

  const hsbChartData = useMemo(
    () =>
      hsbData.slice(0, 8).map((item) => ({
        ...item,
        shortName: item.name.length > 22 ? `${item.name.slice(0, 20)}…` : item.name,
      })),
    [hsbData],
  );

  const handleProvinceChange = (nextProv: string) => {
    setSelectedProvince(nextProv);
    const matches = nextProv === "ALL" ? umkData : umkData.filter((r) => r.province === nextProv);
    if (matches.length > 0 && !matches.some((r) => r.regionName === selectedRegionName)) {
      setSelectedRegionName(matches[0]!.regionName);
    }
  };

  const handleSelectCityAndScroll = (regionName: string) => {
    const target = umkData.find((r) => r.regionName === regionName);
    if (target) {
      setSelectedProvince("ALL");
      setSelectedRegionName(target.regionName);
      kpiSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  };

  const primaryActionPath = isAuthenticated ? "/dashboard" : "/login";
  const primaryActionLabel = isAuthenticated ? "Buka Dashboard" : "Masuk ke Sistem";
  const isDkiSelected = selectedRegion?.regionName === "DKI Jakarta";

  return (
    <div className="min-h-screen bg-[#f8fafc] dark:bg-background text-foreground flex flex-col">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-white/95 dark:bg-background/95 backdrop-blur-md">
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

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-muted-foreground">
            <a
              href="#cek-harga-daerah"
              className="px-3 py-1.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-primary font-semibold"
            >
              Harga Daerah Jabodetabek
            </a>
            <a href="#mini-rab-hsp" className="hover:text-primary transition-colors">
              Simulasi HSP
            </a>
            <a href="#grafik-jabodetabek" className="hover:text-primary transition-colors">
              Grafik Perbandingan
            </a>
            <a href="#direktori-wilayah" className="hover:text-primary transition-colors">
              Direktori 9 Wilayah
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
        {/* Contained Dark-Navy Hero Card (SarjanaTeknik-inspired) */}
        <section id="cek-harga-daerah" className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-8 pb-6">
          <div className="rounded-2xl bg-gradient-to-br from-[#0b1d4d] via-[#122c72] to-[#1b3a8a] text-white p-6 sm:p-10 shadow-xl space-y-6">
            <div className="max-w-3xl mx-auto text-center space-y-3">
              <div className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-semibold tracking-wide uppercase text-blue-100">
                <MapPin className="h-3.5 w-3.5 text-amber-400" />
                Database Acuan 2026 • Bangun Jakarta DKI &amp; SE DJBK No. 47/2026
              </div>

              <h1 className="animate-fade-up anim-delay-100 text-2xl sm:text-4xl font-bold tracking-tight leading-tight">
                Referensi Harga Satuan Daerah, Upah &amp; Pekerjaan Konstruksi{" "}
                <span className="text-sky-300">Wilayah Jabodetabek</span>
              </h1>

              <p className="animate-fade-up anim-delay-200 text-sm sm:text-base text-blue-100/85 max-w-2xl mx-auto leading-relaxed">
                Bandingkan acuan upah tenaga kerja, cuplikan harga material survei DKI Jakarta, dan
                estimasi pekerjaan HSP 2026 pada 9 kota/kabupaten Jabodetabek sebelum menyusun RAB
                di dashboard administrator.
              </p>
            </div>

            {/* Embedded White Region Selector Card */}
            <div className="animate-fade-up anim-delay-300 rounded-xl bg-white dark:bg-card text-foreground p-4 sm:p-5 shadow-lg border border-white/15">
              <div className="grid gap-3 md:grid-cols-12 items-end">
                <div className="md:col-span-4 space-y-1.5">
                  <label
                    htmlFor="selector-province"
                    className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    1. Pilih Provinsi (3 Provinsi)
                  </label>
                  <Select
                    id="selector-province"
                    value={selectedProvince}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                  >
                    <option value="ALL">Semua Jabodetabek ({umkData.length} Daerah)</option>
                    {provinceOptions.map((p) => (
                      <option key={p.province} value={p.province}>
                        {p.province} ({p.count} Daerah)
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="md:col-span-5 space-y-1.5">
                  <label
                    htmlFor="selector-region"
                    className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    2. Pilih Kota / Kabupaten
                  </label>
                  <Select
                    id="selector-region"
                    value={selectedRegion?.regionName ?? ""}
                    onChange={(e) => setSelectedRegionName(e.target.value)}
                  >
                    {filteredRegions.map((r) => (
                      <option key={r.regionName} value={r.regionName}>
                        {r.regionName} ({r.wageType}: {formatCurrency(r.monthlyWage)})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="md:col-span-3">
                  <Button
                    type="button"
                    className="w-full h-10"
                    onClick={() =>
                      kpiSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" })
                    }
                  >
                    <Search className="h-4 w-4" />
                    Tampilkan Harga
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* KPI Summary Banner Card */}
        {selectedRegion && (
          <section ref={kpiSectionRef} className="mx-auto max-w-7xl px-4 sm:px-6 pb-6 scroll-mt-20">
            <Reveal>
              <Card className="border-slate-200/90 dark:border-border shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
                    {/* Left: Region Identity */}
                    <div className="lg:col-span-5 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="default" className="text-[10px] uppercase tracking-wider">
                          {selectedRegion.wageType} 2026
                        </Badge>
                        <span className="text-xs font-medium text-muted-foreground">
                          Provinsi {selectedRegion.province}
                        </span>
                      </div>
                      <h2 className="text-2xl font-bold tracking-tight text-foreground">
                        {selectedRegion.regionName}
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Acuan Regulasi:{" "}
                        <span className="font-medium text-foreground">
                          {selectedRegion.sshRegulation}
                        </span>
                      </p>
                    </div>

                    {/* Center: 2 Bordered KPI Boxes */}
                    <div className="lg:col-span-5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-border bg-muted/25 p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          {selectedRegion.wageType} 2026 Resmi
                        </p>
                        <p className="text-xl font-bold font-mono tabular-nums text-primary mt-1">
                          {formatCurrency(selectedRegion.monthlyWage)}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Est. Harian: {formatCurrency(selectedRegion.dailyWageEstimate)} / OH
                        </p>
                      </div>

                      <div className="rounded-xl border border-border bg-muted/25 p-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Rasio Upah vs DKI
                        </p>
                        <p className="text-xl font-bold font-mono tabular-nums text-primary mt-1">
                          {wageRatio.toFixed(4)}x
                        </p>
                        <p
                          className={cn(
                            "text-[11px] font-medium mt-0.5",
                            isDkiSelected
                              ? "text-muted-foreground"
                              : wageDeltaPercent > 0
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-600 dark:text-emerald-400",
                          )}
                        >
                          {isDkiSelected
                            ? "Baseline Standar DKI Jakarta"
                            : `${wageDeltaPercent >= 0 ? "+" : ""}${wageDeltaPercent.toFixed(2)}% vs DKI Jakarta`}
                        </p>
                      </div>
                    </div>

                    {/* Right: Direct Action to System */}
                    <div className="lg:col-span-2 flex flex-col gap-2">
                      <Button asChild className="w-full">
                        <Link to={primaryActionPath}>
                          {isAuthenticated ? "Kelola RAB" : "Masuk Sistem"}
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                      <p className="text-[11px] text-center text-muted-foreground">
                        {isDkiSelected
                          ? "API Bangun Jakarta Aktif"
                          : selectedRegionSsh
                            ? `${selectedRegionSsh.itemCount} item SSH tersimpan`
                            : "Siap import Excel SSH"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Reveal>
          </section>
        )}

        {/* Main 5-Column Price Table (SarjanaTeknik-inspired with Soft-Blue Target Column) */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-10">
          <Reveal>
            <Card className="border-slate-200/90 dark:border-border shadow-sm overflow-hidden">
              <CardHeader className="border-b border-border/60 bg-white dark:bg-card pb-4 space-y-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  {/* Category Pill Tabs with Counts */}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={categoryFilter === "ALL" ? "default" : "outline"}
                      onClick={() => setCategoryFilter("ALL")}
                    >
                      Semua Item ({countsByCategory.ALL})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={categoryFilter === "UPAH" ? "default" : "outline"}
                      onClick={() => setCategoryFilter("UPAH")}
                    >
                      Upah Kerja ({countsByCategory.UPAH})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={categoryFilter === "MATERIAL" ? "default" : "outline"}
                      onClick={() => setCategoryFilter("MATERIAL")}
                    >
                      <Package className="h-3.5 w-3.5" />
                      Material DKI ({countsByCategory.MATERIAL})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={categoryFilter === "HSP" ? "default" : "outline"}
                      onClick={() => setCategoryFilter("HSP")}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Pekerjaan HSP ({countsByCategory.HSP})
                    </Button>
                  </div>

                  {/* Instant Search Input */}
                  <div className="relative w-full lg:w-72">
                    <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    <Input
                      aria-label="Cari nama bahan, upah, atau pekerjaan"
                      placeholder="Cari nama bahan, upah, pekerjaan..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9 h-9 text-xs"
                    />
                  </div>
                </div>
              </CardHeader>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-muted/50 text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/70">
                    <tr>
                      <th className="py-3 px-4 w-28">Kode</th>
                      <th className="py-3 px-4">Item &amp; Spesifikasi Standar</th>
                      <th className="py-3 px-4 text-center w-24">Satuan</th>
                      <th className="py-3 px-4 text-right w-40">Acuan DKI (2026)</th>
                      <th className="py-3 px-4 text-right w-48 bg-blue-50/80 dark:bg-blue-950/40 text-[#0f2b5c] dark:text-blue-200">
                        {isDkiSelected
                          ? "Tarif DKI Jakarta"
                          : `Estimasi ${selectedRegion?.shortLabel ?? "Daerah"}`}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 bg-white dark:bg-card">
                    {loadingPublicData && visibleRows.length <= 4 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-8 text-center text-xs text-muted-foreground"
                        >
                          Memuat cuplikan data material &amp; HSP 2026 dari Bangun Jakarta...
                        </td>
                      </tr>
                    ) : visibleRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-8 text-center text-xs text-muted-foreground"
                        >
                          Tidak ada item yang cocok dengan pencarian Anda.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-muted/30">
                          <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                            {row.code}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-foreground leading-snug">{row.name}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{row.spec}</p>
                          </td>
                          <td className="py-3 px-4 text-center font-semibold text-xs text-foreground">
                            {row.unit}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                            {formatCurrency(row.dkiBasePrice)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-primary bg-blue-50/50 dark:bg-blue-950/25 whitespace-nowrap">
                            {formatCurrency(row.regionalEstimatePrice)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-border/60 bg-slate-50/80 dark:bg-muted/30 px-4 py-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-[11px] text-muted-foreground">
                <span>
                  {isDkiSelected
                    ? "Tarif DKI bersumber langsung dari portal Bangun Jakarta & SE DJBK No. 47/SE/Dk/2026."
                    : `Kolom Estimasi ${selectedRegion?.shortLabel} dihitung indikatif memakai rasio UMP/UMK (${wageRatio.toFixed(4)}x). Untuk tarif resmi Perwali/Perbup, impor Excel SSH di dalam sistem.`}
                </span>
                <span className="font-semibold text-foreground shrink-0">
                  Total {visibleRows.length} item ditampilkan
                </span>
              </div>
            </Card>
          </Reveal>
        </section>

        {/* Simulasi Mini RAB — 6 HSP Cards Grid (SarjanaTeknik-inspired) */}
        <section id="mini-rab-hsp" className="mx-auto max-w-7xl px-4 sm:px-6 pb-12 scroll-mt-20">
          <Reveal>
            <Card className="border-slate-200/90 dark:border-border shadow-sm">
              <CardHeader className="pb-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Calculator className="h-5 w-5 text-primary" />
                      Simulasi Mini RAB — Cuplikan Pekerjaan HSP 2026
                    </CardTitle>
                    <CardDescription className="text-xs mt-1">
                      Contoh harga satuan pekerjaan terpasang (termasuk overhead &amp; profit 15%)
                      untuk wilayah{" "}
                      <span className="font-semibold text-foreground">
                        {selectedRegion?.regionName}
                      </span>
                      .
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="outline" asChild className="shrink-0">
                    <Link to={primaryActionPath}>
                      Akses 2.200+ HSP Lengkap
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </CardHeader>

              <CardContent>
                {sampleHsp.length === 0 ? (
                  <div className="py-10 text-center text-xs text-muted-foreground">
                    {loadingPublicData
                      ? "Memuat cuplikan kartu HSP Bangun Jakarta..."
                      : "Data HSP publik sedang tidak tersedia. Masuk ke sistem untuk mengakses katalog AHSP lokal."}
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {sampleHsp.slice(0, 6).map((item) => {
                      const regionalPrice = Math.round(item.totalPrice * wageRatio);
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-border bg-white dark:bg-card p-4 flex flex-col justify-between gap-4 transition-all duration-300 hover:border-primary/60 hover:shadow-md"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                variant="secondary"
                                className="text-[10px] font-semibold bg-blue-50 text-[#0f2b5c] dark:bg-blue-950/60 dark:text-blue-200"
                              >
                                {item.categoryName}
                              </Badge>
                              {!isDkiSelected && (
                                <span className="text-[11px] font-mono tabular-nums text-muted-foreground line-through">
                                  DKI: {formatCurrency(item.totalPrice)}
                                </span>
                              )}
                            </div>

                            <h3 className="text-sm font-semibold text-foreground leading-snug line-clamp-2">
                              {item.name}
                            </h3>

                            <p className="text-[11px] text-muted-foreground">
                              Satuan: <span className="font-semibold text-foreground">{item.unit}</span>{" "}
                              • {item.reference}
                            </p>
                          </div>

                          <div className="border-t border-dashed border-border pt-3 flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-muted-foreground">
                              {isDkiSelected ? "Tarif HSP DKI:" : `Est. ${selectedRegion?.shortLabel}:`}
                            </span>
                            <span className="text-base font-bold font-mono tabular-nums text-primary">
                              {formatCurrency(regionalPrice)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </Reveal>
        </section>

        {/* Visual Comparison Charts (Jabodetabek UMK & DKI HSB) */}
        <section
          id="grafik-jabodetabek"
          className="py-12 bg-white dark:bg-card/40 border-y border-border/60 scroll-mt-16"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
            <Reveal className="max-w-2xl space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5" />
                Grafik Perbandingan Jabodetabek 2026
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-foreground">
                Visualisasi Upah 9 Wilayah &amp; Tarif Bangunan per m²
              </h2>
            </Reveal>

            <div className="grid gap-6 lg:grid-cols-2">
              <Reveal delayMs={60}>
                <Card className="h-full">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      Perbandingan UMP / UMK 2026 — 9 Wilayah Jabodetabek
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Wilayah aktif ({selectedRegion?.shortLabel}) disorot dengan warna kuning
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <div className="h-[320px] w-full">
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
                            formatter={(value: number, _name, item) => {
                              const daily = (item?.payload as JabodetabekWageBenchmark | undefined)
                                ?.dailyWageEstimate;
                              return [
                                `${formatCurrency(value)} / bln${
                                  daily ? ` (Est. ${formatCurrency(daily)}/hari)` : ""
                                }`,
                                "UMP/UMK 2026",
                              ];
                            }}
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
                                  entry.regionName === selectedRegion?.regionName
                                    ? "#eab308"
                                    : entry.regionName === "DKI Jakarta"
                                      ? "#0f2b5c"
                                      : "#2563eb"
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </Reveal>

              <Reveal delayMs={120}>
                <Card className="h-full">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">
                      Harga Satuan Bangunan (HSB) per m² — DKI Jakarta 2026
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Tarif konstruksi per meter persegi resmi dari portal Bangun Jakarta
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    {loadingPublicData ? (
                      <div className="h-[320px] flex items-center justify-center text-xs text-muted-foreground">
                        Memuat data HSB resmi Bangun Jakarta...
                      </div>
                    ) : hsbChartData.length === 0 ? (
                      <div className="h-[320px] flex flex-col items-center justify-center text-center px-4 text-xs text-muted-foreground gap-2">
                        <Building2 className="h-8 w-8 text-muted-foreground/60" />
                        <p>Data HSB publik sedang tidak dapat dijangkau saat ini.</p>
                      </div>
                    ) : (
                      <div className="h-[320px] w-full">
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
                  </CardContent>
                </Card>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Direktori Cepat 9 Wilayah Jabodetabek (Clickable Directory Cards) */}
        <section id="direktori-wilayah" className="mx-auto max-w-7xl px-4 sm:px-6 py-12 scroll-mt-16">
          <Reveal className="space-y-6">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Direktori Acuan 9 Wilayah Jabodetabek
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Klik salah satu wilayah di bawah untuk langsung mengganti tabel estimasi dan kartu
                simulasi di atas.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {umkData.map((region) => {
                const isActive = region.regionName === selectedRegion?.regionName;
                const ratio =
                  dkiBaseline && dkiBaseline.monthlyWage > 0
                    ? region.monthlyWage / dkiBaseline.monthlyWage
                    : 1;
                return (
                  <button
                    key={region.regionName}
                    type="button"
                    onClick={() => handleSelectCityAndScroll(region.regionName)}
                    className={cn(
                      "text-left rounded-xl border p-4 transition-all duration-200 flex items-center justify-between gap-3 bg-white dark:bg-card hover:border-primary/70 hover:shadow-sm",
                      isActive ? "border-primary ring-2 ring-primary/20" : "border-border",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {region.regionName}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {region.province} • {region.sshRegulation}
                      </p>
                    </div>
                    <Badge
                      variant={isActive ? "default" : "secondary"}
                      className="font-mono tabular-nums text-[11px] shrink-0"
                    >
                      {ratio.toFixed(2)}x
                    </Badge>
                  </button>
                );
              })}
            </div>
          </Reveal>
        </section>

        {/* 4-Step Standardized Workflow */}
        <section className="py-12 bg-white dark:bg-card/40 border-t border-border/60">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
            <Reveal>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Alur Penyusunan RAB di Dalam Sistem
              </h2>
            </Reveal>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item, idx) => (
                <Reveal key={item.step} delayMs={idx * 70}>
                  <div className="h-full rounded-xl border border-border bg-background p-4 space-y-2.5">
                    <span className="inline-block font-mono text-[11px] font-bold px-2.5 py-0.5 rounded bg-[#0f2b5c] text-amber-400">
                      TAHAP {item.step}
                    </span>
                    <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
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
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5 max-w-2xl">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                Mulai Penyusunan RAB &amp; Kontrol Anggaran Proyek
              </h2>
              <p className="text-sm text-blue-100/85">
                Masuk ke dashboard administrator untuk menyalin 14.000+ material &amp; 2.200+ AHSP
                DKI 2026, mengimpor Excel SSH Bodetabek, dan mencetak laporan PDF/Excel.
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
      <footer className="border-t border-border bg-white dark:bg-background">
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
