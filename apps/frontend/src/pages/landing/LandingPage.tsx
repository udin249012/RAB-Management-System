import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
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
  BangunJakartaCatalogItem,
  BangunJakartaHsbItem,
  BangunJakartaHspItem,
  JabodetabekWageBenchmark,
  PaginationMeta,
  RegionalPriceEntry,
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

type HeroPreviewTab = "rab" | "ahsp" | "monitoring";
type ExplorerTab = "charts" | "prices" | "estimator";
type PriceRowCategory = "MATERIAL" | "HSP" | "ALAT" | "UPAH";

function shortenHsbLabel(raw: string): string {
  return raw
    .replace(/Bangunan Gedung Negara/gi, "Gedung")
    .replace(/Gedung Negara Tidak Sederhana/gi, "Gedung Tdk Sederhana")
    .replace(/Gedung Negara Sederhana/gi, "Gedung Sederhana")
    .replace(/Rumah Negara Tipe/gi, "Rumah Tipe")
    .replace(/Rumah Tinggal/gi, "Rumah")
    .replace(/Pagar Depan Gedung Negara/gi, "Pagar Depan Gedung")
    .replace(/Pagar Belakang Gedung Negara/gi, "Pagar Blkg Gedung")
    .replace(/Pagar Belakang Rumah Negara/gi, "Pagar Blkg Rumah")
    .replace(/Pagar Depan Rumah Negara/gi, "Pagar Depan Rumah")
    .trim();
}

function buildPageNumbers(current: number, total: number): Array<number | "..."> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "..."> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push("...");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

const REGION_OFFICIAL_SOURCES: Record<
  string,
  { label: string; portal: string; url?: string; isDirectApi?: boolean }
> = {
  "DKI Jakarta": {
    label: "API Publik Bangun Jakarta (DCKTRP Provinsi DKI Jakarta) — TA 2026",
    portal: "dcktrp.jakarta.go.id/bangunjakarta",
    url: "https://dcktrp.jakarta.go.id/bangunjakarta/",
    isDirectApi: true,
  },
  "Kota Bekasi": {
    label: "Perwali Kota Bekasi No. 28 Tahun 2025 (SSH TA 2026)",
    portal: "JDIH BPK RI (peraturan.bpk.go.id)",
    url: "https://peraturan.bpk.go.id/Details/351303/perwali-kota-bekasi-no-28-tahun-2025",
  },
  "Kota Depok": {
    label: "Perwali Kota Depok No. 19 Tahun 2025 (SSH Barang TA 2026)",
    portal: "JDIH BPK RI (peraturan.bpk.go.id)",
    url: "https://peraturan.bpk.go.id/Details/333784/perwali-kota-depok-no-19-tahun-2025",
  },
  "Kab. Bogor": {
    label: "Perbup Kab. Bogor No. 17 Tahun 2025 (SSH TA 2026)",
    portal: "JDIH BPK RI (peraturan.bpk.go.id)",
    url: "https://peraturan.bpk.go.id/Details/325798/perbup-kab-bogor-no-17-tahun-2025",
  },
  "Kota Tangerang": {
    label: "Perwali Kota Tangerang No. 8 Tahun 2025 (SSH Barang/Jasa TA 2025)",
    portal: "JDIH BPK RI (peraturan.bpk.go.id)",
    url: "https://peraturan.bpk.go.id/Details/321059/perwali-kota-tangerang-no-8-tahun-2025",
  },
  "Kab. Tangerang": {
    label: "Perbup Kab. Tangerang No. 68 Tahun 2025 (SSH Barang TA 2026)",
    portal: "JDIH BPK RI (peraturan.bpk.go.id)",
    url: "https://peraturan.bpk.go.id/Details/346860/perbup-kab-tangerang-no-68-tahun-2025",
  },
  "Kab. Bekasi": {
    label: "Lampiran SSH konstruksi publik belum tersedia di JDIH BPK RI",
    portal: "Upload Excel SSH resmi via Katalog → Harga Acuan",
  },
  "Kota Bogor": {
    label: "Lampiran SSH konstruksi publik belum tersedia di JDIH BPK RI",
    portal: "Upload Excel SSH resmi via Katalog → Harga Acuan",
  },
  "Kota Tangerang Selatan": {
    label: "Lampiran SSH konstruksi publik belum tersedia di JDIH BPK RI",
    portal: "Upload Excel SSH resmi via Katalog → Harga Acuan",
  },
};

const FALLBACK_JABODETABEK_UMK_2026: JabodetabekWageBenchmark[] = [
  {
    regionName: "Kota Bekasi",
    shortLabel: "Kota Bekasi",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5999443,
    dailyWageEstimate: 239978,
    sshRegulation: "Perwali Bekasi No. 28 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kab. Bekasi",
    shortLabel: "Kab. Bekasi",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5938885,
    dailyWageEstimate: 237555,
    sshRegulation: "SK UMK Jabar 2026 (SSH via Upload Excel)",
  },
  {
    regionName: "DKI Jakarta",
    shortLabel: "DKI Jakarta",
    province: "DKI Jakarta",
    wageType: "UMP",
    monthlyWage: 5729876,
    dailyWageEstimate: 229195,
    sshRegulation: "API Live Bangun Jakarta (DCKTRP DKI 2026)",
  },
  {
    regionName: "Kota Depok",
    shortLabel: "Kota Depok",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5522662,
    dailyWageEstimate: 220906,
    sshRegulation: "Perwali Depok No. 19 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kota Bogor",
    shortLabel: "Kota Bogor",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5437203,
    dailyWageEstimate: 217488,
    sshRegulation: "SK UMK Jabar 2026 (SSH via Upload Excel)",
  },
  {
    regionName: "Kota Tangerang",
    shortLabel: "Kota Tangerang",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5399406,
    dailyWageEstimate: 215976,
    sshRegulation: "Perwali Tangerang No. 8 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kota Tangerang Selatan",
    shortLabel: "Tangsel",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5247870,
    dailyWageEstimate: 209915,
    sshRegulation: "SK UMK Banten 2026 (SSH via Upload Excel)",
  },
  {
    regionName: "Kab. Tangerang",
    shortLabel: "Kab. Tangerang",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5210377,
    dailyWageEstimate: 208415,
    sshRegulation: "Perbup Tangerang No. 68 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kab. Bogor",
    shortLabel: "Kab. Bogor",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5161769,
    dailyWageEstimate: 206471,
    sshRegulation: "Perbup Bogor No. 17 Tahun 2025 (JDIH BPK RI)",
  },
];

const CORE_MODULES = [
  {
    icon: FolderKanban,
    title: "Penyusunan & Revisi RAB Multi-Divisi",
    description:
      "Kelompokkan item pekerjaan per divisi, kunci snapshot harga satuan saat dokumen difinalisasi, dan lacak setiap versi revisi secara terstruktur.",
    wide: true,
  },
  {
    icon: Database,
    title: "Katalog Master & Harga Acuan Jabodetabek",
    description:
      "Kelola master barang internal sekaligus tarik referensi 14.000+ survei material Bangun Jakarta DKI dan import Excel SSH Bodetabek.",
    wide: true,
  },
  {
    icon: Calculator,
    title: "Analisis Harga Satuan (AHSP)",
    description:
      "Hitung harga satuan dari koefisien tenaga, material, dan peralatan atau salin 1 klik dari 2.200+ acuan HSP DKI 2026.",
    wide: false,
  },
  {
    icon: TrendingUp,
    title: "Monitoring Realisasi Anggaran",
    description:
      "Bandingkan realisasi biaya aktual terhadap pagu RAB tiap proyek untuk mendeteksi deviasi anggaran lebih awal.",
    wide: false,
  },
  {
    icon: FileSpreadsheet,
    title: "Laporan & Ekspor Resmi PDF / Excel",
    description:
      "Cetak dokumen RAB resmi lengkap dengan kop perusahaan dan ekspor tabel rekapitulasi proyek ke Excel siap arsip.",
    wide: false,
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Master Harga & SSH",
    description: "Susun katalog barang internal atau salin acuan DKI & SSH Jabodetabek.",
  },
  {
    step: "02",
    title: "Analisis AHSP",
    description: "Tetapkan koefisien tenaga, bahan, dan alat dengan kalkulasi otomatis.",
  },
  {
    step: "03",
    title: "Finalisasi RAB",
    description: "Validasi volume per divisi pekerjaan dan kunci snapshot harga final.",
  },
  {
    step: "04",
    title: "Kontrol Realisasi",
    description: "Pantau serapan biaya aktual dan ekspor laporan PDF/Excel berkala.",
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

const LANDING_SECTIONS = [
  { id: "beranda", label: "Beranda", mobileLabel: "Beranda" },
  { id: "modul-sistem", label: "Modul Utama", mobileLabel: "Modul" },
  { id: "eksplorasi-jabodetabek", label: "Acuan Jabodetabek", mobileLabel: "Acuan" },
  { id: "alur-kerja", label: "Alur Kerja", mobileLabel: "Alur Kerja" },
] as const;

type LandingSectionId = (typeof LANDING_SECTIONS)[number]["id"];

export function LandingPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [activeSection, setActiveSection] = useState<LandingSectionId>("beranda");

  const [umkData, setUmkData] = useState<JabodetabekWageBenchmark[]>(FALLBACK_JABODETABEK_UMK_2026);
  const [hsbData, setHsbData] = useState<BangunJakartaHsbItem[]>([]);
  const [regionalSummary, setRegionalSummary] = useState<RegionalSshRegionSummary[]>([]);
  const [loadingPublicData, setLoadingPublicData] = useState(true);

  const [heroPreviewTab, setHeroPreviewTab] = useState<HeroPreviewTab>("rab");
  const [selectedRegionName, setSelectedRegionName] = useState<string>("DKI Jakarta");
  const [explorerTab, setExplorerTab] = useState<ExplorerTab>("charts");
  const [priceCategory, setPriceCategory] = useState<PriceRowCategory>("MATERIAL");
  const [priceSearchInput, setPriceSearchInput] = useState("");
  const [activeSearchQuery, setActiveSearchQuery] = useState("");
  const [pricePage, setPricePage] = useState(1);
  const [liveCatalogItems, setLiveCatalogItems] = useState<BangunJakartaCatalogItem[]>([]);
  const [liveHspItems, setLiveHspItems] = useState<BangunJakartaHspItem[]>([]);
  const [liveRegionalItems, setLiveRegionalItems] = useState<RegionalPriceEntry[]>([]);
  const [catalogTotalCount, setCatalogTotalCount] = useState<number>(0);
  const [hspTotalCount, setHspTotalCount] = useState<number>(0);
  const [equipmentTotalCount, setEquipmentTotalCount] = useState<number>(0);
  const [laborTotalCount, setLaborTotalCount] = useState<number>(0);
  const [activeMeta, setActiveMeta] = useState<PaginationMeta | undefined>();
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [selectedHsbId, setSelectedHsbId] = useState("");
  const [simAreaM2, setSimAreaM2] = useState("150");

  useEffect(() => {
    let rafId = 0;

    const getHeaderHeight = () =>
      document.querySelector("header")?.getBoundingClientRect().height ?? 64;

    const updateActiveSection = () => {
      rafId = 0;
      const scrollBottom = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight > 0 && scrollBottom >= docHeight - 40) {
        setActiveSection("alur-kerja");
        return;
      }

      const headerHeight = getHeaderHeight();
      const triggerY = Math.max(headerHeight + 36, window.innerHeight * 0.25);
      let current: LandingSectionId = "beranda";
      for (const sec of LANDING_SECTIONS) {
        const el = document.getElementById(sec.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= triggerY) {
          current = sec.id;
        }
      }
      setActiveSection(current);
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateActiveSection);
    };

    updateActiveSection();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const scrollToSection = (sectionId: LandingSectionId) => {
    setActiveSection(sectionId);
    const el = document.getElementById(sectionId);
    if (!el) return;
    const headerHeight = document.querySelector("header")?.getBoundingClientRect().height ?? 64;
    const targetTop = Math.max(0, window.scrollY + el.getBoundingClientRect().top - headerHeight);
    window.scrollTo?.({ top: targetTop, behavior: "smooth" });
  };

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      priceReferencesApi.getPublicOverview(),
      priceReferencesApi.listPublicCatalog({
        sourceMode: "survey",
        page: 1,
        limit: 10,
        kategoriMaterialId: 2,
      }),
      priceReferencesApi.listPublicHsp({ page: 1, limit: 10 }),
      priceReferencesApi.listPublicCatalog({
        sourceMode: "survey",
        page: 1,
        limit: 1,
        kategoriMaterialId: 1,
      }),
      priceReferencesApi.listPublicCatalog({
        sourceMode: "survey",
        page: 1,
        limit: 1,
        kategoriMaterialId: 3,
      }),
    ])
      .then(([overviewRes, catRes, hspRes, eqpRes, labRes]) => {
        if (!active) return;
        if (overviewRes.status === "fulfilled") {
          const res = overviewRes.value;
          if (res.umk2026?.length) setUmkData(res.umk2026);
          const hsbList = res.dkiHsb ?? [];
          setHsbData(hsbList);
          if (hsbList.length > 0) {
            const preferred =
              hsbList.find((item) => item.name.toLowerCase().includes("gedung")) ?? hsbList[0];
            if (preferred) setSelectedHsbId(String(preferred.id));
          }
          setRegionalSummary(res.regionalSshSummary ?? []);
        }
        if (catRes.status === "fulfilled") {
          setLiveCatalogItems(catRes.value.items);
          setCatalogTotalCount(catRes.value.meta?.total ?? catRes.value.items.length);
          setActiveMeta(catRes.value.meta);
        }
        if (hspRes.status === "fulfilled") {
          setLiveHspItems(hspRes.value.items);
          setHspTotalCount(hspRes.value.meta?.total ?? hspRes.value.items.length);
        }
        if (eqpRes.status === "fulfilled") {
          setEquipmentTotalCount(eqpRes.value.meta?.total ?? eqpRes.value.items.length);
        }
        if (labRes.status === "fulfilled") {
          setLaborTotalCount(labRes.value.meta?.total ?? labRes.value.items.length);
        }
      })
      .finally(() => {
        if (active) setLoadingPublicData(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedRegion = useMemo(
    () => umkData.find((r) => r.regionName === selectedRegionName) ?? umkData[2] ?? umkData[0],
    [umkData, selectedRegionName],
  );

  const dkiBaseline = useMemo(
    () => umkData.find((r) => r.regionName === "DKI Jakarta") ?? umkData[2] ?? umkData[0],
    [umkData],
  );

  const regionalCountMap = useMemo(
    () => new Map(regionalSummary.map((r) => [r.regionName.toLowerCase(), r])),
    [regionalSummary],
  );

  const isDkiSelected = selectedRegion?.regionName === "DKI Jakarta";
  const selectedRegionSource =
    REGION_OFFICIAL_SOURCES[selectedRegion?.regionName ?? "DKI Jakarta"] ??
    {
      label: "API Publik Bangun Jakarta (DCKTRP Provinsi DKI Jakarta) — TA 2026",
      portal: "dcktrp.jakarta.go.id/bangunjakarta",
      url: "https://dcktrp.jakarta.go.id/bangunjakarta/",
      isDirectApi: true,
    };
  const selectedRegionalSummary = regionalCountMap.get(
    (selectedRegion?.regionName ?? "").toLowerCase(),
  );

  useEffect(() => {
    if (explorerTab !== "prices") return;

    let active = true;
    setLoadingPrices(true);

    const run = async () => {
      try {
        if (!isDkiSelected && selectedRegion?.regionName) {
          const res = await priceReferencesApi.listPublicRegionalPrices({
            regionName: selectedRegion.regionName,
            search: activeSearchQuery || undefined,
            page: pricePage,
            limit: 10,
          });
          if (!active) return;
          setLiveRegionalItems(res.items);
          setActiveMeta(res.meta);
        } else if (priceCategory === "HSP") {
          const res = await priceReferencesApi.listPublicHsp({
            search: activeSearchQuery || undefined,
            page: pricePage,
            limit: 10,
          });
          if (!active) return;
          setLiveHspItems(res.items);
          setActiveMeta(res.meta);
          if (!activeSearchQuery && res.meta?.total) {
            setHspTotalCount(res.meta.total);
          }
        } else {
          const kategoriMaterialId: 1 | 2 | 3 =
            priceCategory === "ALAT" ? 1 : priceCategory === "UPAH" ? 3 : 2;
          const res = await priceReferencesApi.listPublicCatalog({
            sourceMode: "survey",
            search: activeSearchQuery || undefined,
            page: pricePage,
            limit: 10,
            kategoriMaterialId,
          });
          if (!active) return;
          setLiveCatalogItems(res.items);
          setActiveMeta(res.meta);
          if (!activeSearchQuery && res.meta?.total) {
            if (priceCategory === "MATERIAL") setCatalogTotalCount(res.meta.total);
            else if (priceCategory === "ALAT") setEquipmentTotalCount(res.meta.total);
            else setLaborTotalCount(res.meta.total);
          }
        }
      } catch {
        if (!active) return;
        if (!isDkiSelected) {
          setLiveRegionalItems([]);
          setActiveMeta({ page: 1, limit: 10, total: 0, totalPages: 1 });
        }
      } finally {
        if (active) setLoadingPrices(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [
    explorerTab,
    isDkiSelected,
    selectedRegion?.regionName,
    priceCategory,
    pricePage,
    activeSearchQuery,
  ]);

  const priceRows = useMemo(() => {
    if (!isDkiSelected) {
      return liveRegionalItems.slice(0, 10).map((item) => ({
        id: item.id,
        code: item.code,
        name: item.name,
        meta: item.sourceDocument,
        unit: item.unitSymbol,
        officialPrice: item.unitPrice,
      }));
    }

    if (priceCategory === "HSP") {
      return liveHspItems.slice(0, 10).map((item) => ({
        id: `hsp-${item.id}`,
        code: `HSP-${item.id}`,
        name: item.name,
        meta: `${item.categoryName} • Profit ${item.profitPercent}% • Bangun Jakarta`,
        unit: item.unit,
        officialPrice: item.totalPrice,
      }));
    }

    const prefix = priceCategory === "UPAH" ? "UPH" : priceCategory === "ALAT" ? "ALT" : "BJ";
    return liveCatalogItems.slice(0, 10).map((item) => ({
      id: `${prefix.toLowerCase()}-${item.id}`,
      code: `${prefix}-${item.id}`,
      name: item.name,
      meta: [item.brand, item.subCategory || item.category, "Bangun Jakarta DKI"]
        .filter(Boolean)
        .join(" • "),
      unit: item.unit,
      officialPrice: item.unitPrice,
    }));
  }, [isDkiSelected, liveRegionalItems, priceCategory, liveCatalogItems, liveHspItems]);

  const effectiveTotalItems = activeMeta?.total ?? priceRows.length;
  const effectiveTotalPages = Math.max(1, activeMeta?.totalPages ?? 1);
  const pageNumberButtons = useMemo(
    () => buildPageNumbers(pricePage, effectiveTotalPages),
    [pricePage, effectiveTotalPages],
  );

  const hsbChartData = useMemo(
    () =>
      hsbData.slice(0, 7).map((item) => {
        const clean = shortenHsbLabel(item.name);
        return {
          ...item,
          shortName: clean.length > 21 ? `${clean.slice(0, 19)}…` : clean,
        };
      }),
    [hsbData],
  );

  const selectedHsb = useMemo(
    () => hsbData.find((item) => String(item.id) === selectedHsbId) ?? hsbData[0],
    [hsbData, selectedHsbId],
  );

  const parsedArea = useMemo(() => {
    const val = Number(simAreaM2);
    return Number.isFinite(val) && val > 0 ? Math.min(val, 100000) : 0;
  }, [simAreaM2]);

  const primaryActionPath = isAuthenticated ? "/dashboard" : "/login";
  const primaryActionLabel = isAuthenticated ? "Buka Dashboard" : "Masuk ke Sistem";

  const highestUmk = umkData[0];
  const lowestUmk = umkData[umkData.length - 1];
  const totalBangunJakartaItems =
    (catalogTotalCount || 13750) +
    (hspTotalCount || 2227) +
    (equipmentTotalCount || 185) +
    (laborTotalCount || 85);

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-background text-foreground font-sans flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <BrandLogo className="h-9 w-9 shrink-0 shadow-sm" />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-foreground leading-tight truncate">
                RAB Management System
              </p>
              <p className="text-[11px] text-muted-foreground leading-tight hidden sm:block">
                Enterprise Cost Control &amp; Engineering
              </p>
            </div>
          </Link>

          <nav
            aria-label="Navigasi bagian halaman"
            className="hidden md:flex items-center gap-1 text-sm font-medium"
          >
            {LANDING_SECTIONS.map((sec) => {
              const isActive = activeSection === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(sec.id);
                  }}
                  className={cn(
                    "relative px-3 py-1.5 rounded-md transition-colors whitespace-nowrap",
                    isActive
                      ? "text-primary font-semibold bg-primary/10"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60",
                  )}
                >
                  {sec.label}
                  <span
                    className={cn(
                      "pointer-events-none absolute inset-x-3 -bottom-[15px] h-0.5 rounded-full bg-primary transition-transform duration-200 origin-center",
                      isActive ? "scale-x-100" : "scale-x-0",
                    )}
                  />
                </a>
              );
            })}
          </nav>

          <Button size="sm" asChild className="shrink-0">
            <Link to={primaryActionPath}>
              <Lock className="h-3.5 w-3.5" />
              <span className="sm:hidden">{isAuthenticated ? "Dashboard" : "Masuk"}</span>
              <span className="hidden sm:inline">{primaryActionLabel}</span>
            </Link>
          </Button>
        </div>

        <nav
          aria-label="Navigasi bagian halaman mobile"
          className="md:hidden border-t border-border/50 bg-background/95 px-2 py-1"
        >
          <div className="grid grid-cols-4 gap-1">
            {LANDING_SECTIONS.map((sec) => {
              const isActive = activeSection === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(sec.id);
                  }}
                  className={cn(
                    "text-center text-[11px] py-1 px-1 rounded-md transition-colors whitespace-nowrap truncate",
                    isActive
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {sec.mobileLabel}
                </a>
              );
            })}
          </div>
        </nav>
      </header>

      <main className="flex-1 min-w-0">
        <section
          id="beranda"
          className="relative overflow-hidden border-b border-border/60 dot-bg scroll-mt-24 md:scroll-mt-16 lg:min-h-[calc(100vh-4rem)] lg:flex lg:flex-col lg:justify-center"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-10 sm:py-14 lg:py-12">
            <div className="grid gap-8 lg:gap-10 lg:grid-cols-12 lg:items-center">
              <div className="min-w-0 lg:col-span-6 space-y-5 sm:space-y-6">
                <div className="animate-fade-up inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50/90 dark:border-blue-900 dark:bg-blue-950/40 px-3 py-1 text-xs font-semibold text-[#0f2b5c] dark:text-blue-200 max-w-full">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="truncate">Platform Internal Penyusunan RAB &amp; Kontrol Biaya</span>
                </div>

                <h1 className="animate-fade-up anim-delay-100 text-2xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-foreground leading-[1.16]">
                  Kendalikan Anggaran Proyek dari{" "}
                  <span className="text-primary">Harga Satuan hingga Realisasi</span>
                </h1>

                <p className="animate-fade-up anim-delay-200 text-sm sm:text-base font-sans text-muted-foreground leading-relaxed max-w-xl">
                  Satu ruang kerja terstruktur bagi tim teknik, pengadaan, dan keuangan untuk
                  menyusun RAB berbasis AHSP, menjaga konsistensi harga acuan Jabodetabek, dan
                  memantau serapan biaya aktual proyek.
                </p>

                <div className="animate-fade-up anim-delay-300 flex flex-wrap items-center gap-3">
                  <Button size="lg" asChild className="w-full sm:w-auto">
                    <Link to={primaryActionPath}>
                      {isAuthenticated ? "Masuk ke Dashboard" : "Masuk Administrator"}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild className="w-full sm:w-auto">
                    <a
                      href="#eksplorasi-jabodetabek"
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection("eksplorasi-jabodetabek");
                      }}
                    >
                      <BarChart3 className="h-4 w-4" />
                      Eksplorasi Acuan Jabodetabek
                    </a>
                  </Button>
                </div>

                <div className="animate-fade-up anim-delay-300 grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>Snapshot Harga Terkunci</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>Acuan DKI &amp; SSH 2026</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>Ekspor PDF &amp; Excel</span>
                  </span>
                </div>
              </div>

              <div className="min-w-0 lg:col-span-6 animate-fade-up anim-delay-200">
                <div className="rounded-2xl border border-slate-200 dark:border-border bg-white dark:bg-card shadow-xl overflow-hidden">
                  <div className="bg-[#0f2b5c] text-white px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
                      <span className="text-xs font-semibold text-white truncate">
                        Ringkasan Data Acuan — RAB System
                      </span>
                    </div>
                    <Badge className="bg-amber-400 text-[#0f2b5c] hover:bg-amber-400 text-[10px] font-semibold whitespace-nowrap shrink-0">
                      Data 2026
                    </Badge>
                  </div>

                  <div className="border-b border-border/70 px-3 sm:px-4 py-2 grid grid-cols-3 gap-1.5 bg-slate-50/80 dark:bg-muted/30">
                    <button
                      type="button"
                      onClick={() => setHeroPreviewTab("rab")}
                      className={cn(
                        "px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        heroPreviewTab === "rab"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted",
                      )}
                    >
                      Cakupan DKI
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroPreviewTab("ahsp")}
                      className={cn(
                        "px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        heroPreviewTab === "ahsp"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted",
                      )}
                    >
                      Struktur AHSP
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroPreviewTab("monitoring")}
                      className={cn(
                        "px-2 py-1.5 rounded-md text-[11px] sm:text-xs font-medium whitespace-nowrap text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        heroPreviewTab === "monitoring"
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted",
                      )}
                    >
                      Rentang Upah
                    </button>
                  </div>

                  <div className="p-5 space-y-4 min-h-[268px]">
                    {heroPreviewTab === "rab" && (
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-foreground min-w-0">
                            Komposisi Referensi Publik Bangun Jakarta 2026
                          </span>
                          <span className="font-mono tabular-nums font-bold text-primary shrink-0 whitespace-nowrap">
                            {totalBangunJakartaItems.toLocaleString("id-ID")} item
                          </span>
                        </div>
                        {[
                          {
                            label: "Material Konstruksi (Survei DKI)",
                            count: catalogTotalCount || 13750,
                            color: "bg-primary",
                          },
                          {
                            label: "Harga Satuan Pekerjaan (HSP / AHSP)",
                            count: hspTotalCount || 2227,
                            color: "bg-[#0f2b5c]",
                          },
                          {
                            label: "Peralatan & Sewa Alat",
                            count: equipmentTotalCount || 185,
                            color: "bg-blue-500",
                          },
                          {
                            label: "Upah & Tenaga Kerja",
                            count: laborTotalCount || 85,
                            color: "bg-amber-500",
                          },
                        ].map((row) => {
                          const widthPct = Math.max(
                            4,
                            Math.round((row.count / Math.max(totalBangunJakartaItems, 1)) * 100),
                          );
                          return (
                            <div key={row.label} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-muted-foreground">{row.label}</span>
                                <span className="font-mono tabular-nums font-semibold text-foreground">
                                  {row.count.toLocaleString("id-ID")} item
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-muted overflow-hidden">
                                <div
                                  className={cn(
                                    "h-full rounded-full transition-all duration-500",
                                    row.color,
                                  )}
                                  style={{ width: `${widthPct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        <p className="text-[11px] text-muted-foreground pt-1">
                          Seluruh item dapat disalin langsung ke Katalog Barang dan AHSP internal
                          setelah login administrator.
                        </p>
                      </div>
                    )}

                    {heroPreviewTab === "ahsp" && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">
                            Komposisi Analisis Harga Satuan (AHSP)
                          </span>
                          <Badge variant="secondary" className="text-[10px]">
                            SE DJBK 47/2026
                          </Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-2.5 text-center">
                          <div className="rounded-lg border p-3 bg-muted/25">
                            <p className="text-[11px] text-muted-foreground">Tenaga Kerja</p>
                            <p className="text-sm font-bold font-mono tabular-nums text-primary mt-1">
                              {laborTotalCount || 85} acuan
                            </p>
                          </div>
                          <div className="rounded-lg border p-3 bg-muted/25">
                            <p className="text-[11px] text-muted-foreground">Material</p>
                            <p className="text-sm font-bold font-mono tabular-nums text-primary mt-1">
                              {(catalogTotalCount || 13750).toLocaleString("id-ID")}
                            </p>
                          </div>
                          <div className="rounded-lg border p-3 bg-muted/25">
                            <p className="text-[11px] text-muted-foreground">Peralatan</p>
                            <p className="text-sm font-bold font-mono tabular-nums text-primary mt-1">
                              {equipmentTotalCount || 185} alat
                            </p>
                          </div>
                        </div>
                        <div className="rounded-lg border border-blue-200/80 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 p-3 text-xs text-muted-foreground leading-relaxed">
                          Tersedia{" "}
                          <strong className="text-foreground">
                            {(hspTotalCount || 2227).toLocaleString("id-ID")} pekerjaan HSP
                          </strong>{" "}
                          yang dapat disalin 1 klik ke menu AHSP lengkap dengan koefisien tenaga,
                          material, dan peralatannya.
                        </div>
                      </div>
                    )}

                    {heroPreviewTab === "monitoring" && highestUmk && lowestUmk && (
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">
                            Rentang UMP / UMK 2026 (9 Wilayah Jabodetabek)
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            Berlaku 1 Jan 2026
                          </Badge>
                        </div>
                        <div className="space-y-2.5">
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                Tertinggi — {highestUmk.regionName}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-primary">
                                {formatCurrency(highestUmk.monthlyWage)}
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-primary/15 overflow-hidden">
                              <div className="h-full w-full rounded-full bg-primary" />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                Baseline — {dkiBaseline?.regionName ?? "DKI Jakarta"}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-400">
                                {formatCurrency(dkiBaseline?.monthlyWage ?? 5729876)}
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-amber-500/15 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-500"
                                style={{
                                  width: `${Math.round(((dkiBaseline?.monthlyWage ?? 5729876) / highestUmk.monthlyWage) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                Terendah — {lowestUmk.regionName}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-foreground">
                                {formatCurrency(lowestUmk.monthlyWage)}
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full rounded-full bg-slate-500"
                                style={{
                                  width: `${Math.round((lowestUmk.monthlyWage / highestUmk.monthlyWage) * 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground pt-1">
                          Selisih tertinggi ke terendah sebesar{" "}
                          <strong className="text-foreground">
                            {formatCurrency(highestUmk.monthlyWage - lowestUmk.monthlyWage)}
                          </strong>{" "}
                          per bulan.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="modul-sistem"
          className="py-12 sm:py-16 lg:py-16 border-b border-border/60 scroll-mt-24 md:scroll-mt-16 lg:min-h-[calc(100vh-4rem)] lg:flex lg:flex-col lg:justify-center"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 space-y-8">
            <Reveal className="max-w-3xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Arsitektur Modul Sistem
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Dirancang untuk Alur Kerja Pengendalian Biaya Internal
              </h2>
              <p className="text-sm text-muted-foreground max-w-2xl">
                Seluruh proses perencanaan hingga evaluasi biaya berjalan dalam satu platform
                terintegrasi tanpa spreadsheet terpisah.
              </p>
            </Reveal>

            <div className="grid gap-5 md:grid-cols-6">
              {CORE_MODULES.map((mod, idx) => {
                const Icon = mod.icon;
                return (
                  <Reveal
                    key={mod.title}
                    delayMs={idx * 65}
                    className={cn("min-w-0", mod.wide ? "md:col-span-3" : "md:col-span-2")}
                  >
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

        <section
          id="eksplorasi-jabodetabek"
          className="py-12 sm:py-16 lg:py-16 bg-muted/25 border-b border-border/60 scroll-mt-24 md:scroll-mt-16 lg:min-h-[calc(100vh-4rem)] lg:flex lg:flex-col lg:justify-center"
        >
          <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 space-y-8">
            <Reveal className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  Eksplorasi Acuan Publik Jabodetabek 2026
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Panel Referensi Harga &amp; Upah 9 Wilayah Jabodetabek
                </h2>
                <p className="text-sm text-muted-foreground">
                  Pilih wilayah di panel kiri untuk membandingkan grafik UMP/UMK 2026, melihat
                  cuplikan harga material &amp; HSP DKI, serta mencoba simulasi estimasi luas
                  bangunan.
                </p>
              </div>
              <Button size="sm" variant="outline" asChild className="shrink-0">
                <Link to={primaryActionPath}>
                  Buka Katalog Lengkap di Sistem
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </Reveal>

            <Reveal delayMs={80}>
              <div className="grid gap-6 lg:grid-cols-12 items-start">
                <Card className="min-w-0 lg:col-span-4 lg:sticky lg:top-20 border-slate-200/90 dark:border-border overflow-hidden">
                  <CardHeader className="pb-3 border-b border-border/60">
                    <CardTitle className="text-sm">Pilih Wilayah Jabodetabek (9)</CardTitle>
                    <CardDescription className="text-xs">
                      Aktif:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedRegion?.regionName}
                      </span>{" "}
                      •{" "}
                      {isDkiSelected
                        ? "API Live Bangun Jakarta"
                        : selectedRegionalSummary
                          ? `${selectedRegionalSummary.itemCount} Item SSH Resmi`
                          : "Acuan UMK 2026"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-2.5 space-y-1">
                    {umkData.map((region) => {
                      const active = region.regionName === selectedRegion?.regionName;
                      const sshInfo = regionalCountMap.get(region.regionName.toLowerCase());
                      return (
                        <button
                          key={region.regionName}
                          type="button"
                          onClick={() => {
                            setSelectedRegionName(region.regionName);
                            setPricePage(1);
                            setPriceSearchInput("");
                            setActiveSearchQuery("");
                          }}
                          className={cn(
                            "w-full text-left rounded-lg px-3 py-2.5 transition-colors flex items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active
                              ? "bg-[#0f2b5c] text-white shadow-sm"
                              : "hover:bg-muted text-foreground",
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{region.regionName}</p>
                            <p
                              className={cn(
                                "text-[11px] truncate",
                                active ? "text-blue-100/85" : "text-muted-foreground",
                              )}
                            >
                              {region.sshRegulation}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={cn(
                                "text-xs font-mono tabular-nums font-bold",
                                active ? "text-amber-400" : "text-primary",
                              )}
                            >
                              {formatCurrency(region.monthlyWage)}
                            </p>
                            <p
                              className={cn(
                                "text-[10px]",
                                active ? "text-blue-200" : "text-muted-foreground",
                              )}
                            >
                              {region.regionName === "DKI Jakarta"
                                ? "API DKI Aktif"
                                : sshInfo
                                  ? `${sshInfo.itemCount} SSH`
                                  : region.wageType}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </CardContent>
                </Card>

                <Card className="min-w-0 lg:col-span-8 border-slate-200/90 dark:border-border overflow-hidden">
                  <CardHeader className="border-b border-border/60 pb-4 space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <CardTitle className="text-base truncate">
                          {selectedRegion?.regionName}
                        </CardTitle>
                        <CardDescription className="text-xs truncate">
                          Provinsi {selectedRegion?.province} • {selectedRegion?.sshRegulation}
                        </CardDescription>
                      </div>
                      {selectedRegion && (
                        <Badge
                          variant="secondary"
                          className="font-mono tabular-nums text-[11px] whitespace-nowrap self-start sm:self-auto shrink-0"
                        >
                          {selectedRegion.wageType} 2026:{" "}
                          {formatCurrency(selectedRegion.monthlyWage)}
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1 sm:gap-1.5 rounded-lg bg-muted/60 p-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={explorerTab === "charts" ? "default" : "ghost"}
                        className="h-8 px-1.5 sm:px-3 gap-1 sm:gap-1.5 text-[11px] sm:text-xs whitespace-nowrap"
                        onClick={() => setExplorerTab("charts")}
                      >
                        <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                        <span>Grafik</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={explorerTab === "prices" ? "default" : "ghost"}
                        className="h-8 px-1.5 sm:px-3 gap-1 sm:gap-1.5 text-[11px] sm:text-xs whitespace-nowrap"
                        onClick={() => setExplorerTab("prices")}
                      >
                        <Layers className="h-3.5 w-3.5 shrink-0" />
                        <span>Cuplikan Harga</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={explorerTab === "estimator" ? "default" : "ghost"}
                        className="h-8 px-1.5 sm:px-3 gap-1 sm:gap-1.5 text-[11px] sm:text-xs whitespace-nowrap"
                        onClick={() => setExplorerTab("estimator")}
                      >
                        <Calculator className="h-3.5 w-3.5 shrink-0" />
                        <span>Simulasi m²</span>
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-5 min-w-0">
                    {explorerTab === "charts" && (
                      <div className="space-y-6">
                        <div>
                          <p className="text-xs font-semibold text-foreground mb-1">
                            Perbandingan UMP / UMK 2026 — 9 Wilayah Jabodetabek
                          </p>
                          <p className="text-[11px] text-muted-foreground mb-3">
                            Wilayah terpilih ({selectedRegion?.shortLabel}) ditandai warna kuning.
                          </p>
                          <div className="h-[260px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={umkData}
                                layout="vertical"
                                margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
                              >
                                <CartesianGrid
                                  strokeDasharray="3 3"
                                  horizontal={false}
                                  opacity={0.35}
                                />
                                <XAxis
                                  type="number"
                                  domain={[4800000, 6200000]}
                                  tickFormatter={(val: number) => `${(val / 1000000).toFixed(1)} jt`}
                                  tick={{ fontSize: 11 }}
                                />
                                <YAxis
                                  type="category"
                                  dataKey="shortLabel"
                                  width={100}
                                  tick={{ fontSize: 11 }}
                                />
                                <Tooltip
                                  formatter={(value: number, _name, item) => {
                                    const daily = (
                                      item?.payload as JabodetabekWageBenchmark | undefined
                                    )?.dailyWageEstimate;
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
                                  animationDuration={700}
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
                        </div>

                        <div className="border-t border-border/60 pt-5">
                          <p className="text-xs font-semibold text-foreground mb-1">
                            Harga Satuan Bangunan (HSB) per m² — DKI Jakarta 2026
                          </p>
                          <p className="text-[11px] text-muted-foreground mb-3">
                            Data publik resmi portal Bangun Jakarta (DCKTRP DKI).
                          </p>
                          {loadingPublicData ? (
                            <div className="h-[230px] flex items-center justify-center text-xs text-muted-foreground">
                              Memuat data HSB DKI 2026...
                            </div>
                          ) : hsbChartData.length === 0 ? (
                            <div className="h-[180px] flex flex-col items-center justify-center text-xs text-muted-foreground gap-2">
                              <Building2 className="h-6 w-6 opacity-60" />
                              <span>Data HSB publik belum tersedia saat ini.</span>
                            </div>
                          ) : (
                            <div className="h-[280px] w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                  data={hsbChartData}
                                  layout="vertical"
                                  margin={{ top: 12, right: 20, left: 4, bottom: 4 }}
                                >
                                  <CartesianGrid
                                    strokeDasharray="3 3"
                                    horizontal={false}
                                    opacity={0.35}
                                  />
                                  <XAxis
                                    type="number"
                                    tickFormatter={(val: number) =>
                                      `${(val / 1000000).toFixed(1)} jt`
                                    }
                                    tick={{ fontSize: 11 }}
                                  />
                                  <YAxis
                                    type="category"
                                    dataKey="shortName"
                                    width={142}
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
                                    animationDuration={750}
                                  />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {explorerTab === "prices" && (
                      <div className="space-y-3.5 min-w-0">
                        <div className="rounded-lg border border-blue-200/80 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/25 px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-[11px]">
                          <div className="min-w-0">
                            <span className="font-semibold text-[#0f2b5c] dark:text-blue-200">
                              Sumber Resmi:{" "}
                            </span>
                            <span className="text-foreground">{selectedRegionSource.label}</span>
                          </div>
                          {selectedRegionSource.url ? (
                            <a
                              href={selectedRegionSource.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary font-medium hover:underline shrink-0"
                            >
                              <span>{selectedRegionSource.portal}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground shrink-0">
                              {selectedRegionSource.portal}
                            </span>
                          )}
                        </div>

                        {isDkiSelected && (
                          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              className="text-xs whitespace-nowrap"
                              variant={priceCategory === "MATERIAL" ? "default" : "outline"}
                              onClick={() => {
                                setPriceCategory("MATERIAL");
                                setPricePage(1);
                              }}
                            >
                              Material (
                              {catalogTotalCount > 0
                                ? catalogTotalCount.toLocaleString("id-ID")
                                : "13.750"}
                              )
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="text-xs whitespace-nowrap"
                              variant={priceCategory === "HSP" ? "default" : "outline"}
                              onClick={() => {
                                setPriceCategory("HSP");
                                setPricePage(1);
                              }}
                            >
                              Jasa / HSP (
                              {hspTotalCount > 0
                                ? hspTotalCount.toLocaleString("id-ID")
                                : "2.227"}
                              )
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="text-xs whitespace-nowrap"
                              variant={priceCategory === "ALAT" ? "default" : "outline"}
                              onClick={() => {
                                setPriceCategory("ALAT");
                                setPricePage(1);
                              }}
                            >
                              Peralatan (
                              {equipmentTotalCount > 0
                                ? equipmentTotalCount.toLocaleString("id-ID")
                                : "185"}
                              )
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="text-xs whitespace-nowrap"
                              variant={priceCategory === "UPAH" ? "default" : "outline"}
                              onClick={() => {
                                setPriceCategory("UPAH");
                                setPricePage(1);
                              }}
                            >
                              Upah Kerja (
                              {laborTotalCount > 0
                                ? laborTotalCount.toLocaleString("id-ID")
                                : "85"}
                              )
                            </Button>
                          </div>
                        )}

                        <form
                          className="flex gap-2 w-full"
                          onSubmit={(e) => {
                            e.preventDefault();
                            setPricePage(1);
                            setActiveSearchQuery(priceSearchInput.trim());
                          }}
                        >
                          <div className="relative flex-1 min-w-0">
                            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                            <Input
                              id="landing-price-search"
                              name="landingPriceSearch"
                              aria-label="Cari material, jasa HSP, atau upah"
                              placeholder={
                                isDkiSelected
                                  ? "Cari semen, besi, beton, tukang, alat..."
                                  : `Cari item SSH resmi ${selectedRegion?.shortLabel}...`
                              }
                              value={priceSearchInput}
                              onChange={(e) => setPriceSearchInput(e.target.value)}
                              className="pl-8 h-9 text-xs"
                            />
                          </div>
                          <Button type="submit" size="sm" variant="secondary" className="h-9 px-4 shrink-0">
                            Cari
                          </Button>
                          {activeSearchQuery && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9 px-2.5 text-xs shrink-0"
                              onClick={() => {
                                setPriceSearchInput("");
                                setActiveSearchQuery("");
                                setPricePage(1);
                              }}
                            >
                              Reset
                            </Button>
                          )}
                        </form>

                        <div className="overflow-x-auto rounded-lg border border-border/60 min-h-[540px] flex flex-col justify-between bg-background">
                          <table className="w-full min-w-[520px] table-fixed text-left text-xs">
                            <thead className="bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                              <tr>
                                <th className="py-2.5 px-3 w-[60%]">Uraian &amp; Sumber Dokumen</th>
                                <th className="py-2.5 px-3 text-center w-[15%]">Satuan</th>
                                <th className="py-2.5 px-3 text-right w-[25%] bg-blue-50/70 dark:bg-blue-950/30 text-[#0f2b5c] dark:text-blue-200">
                                  Harga Resmi {selectedRegion?.shortLabel}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/50 bg-background">
                              {loadingPrices ? (
                                Array.from({ length: 10 }, (_, idx) => (
                                  <tr key={`skeleton-${idx}`} className="h-[49px]">
                                    <td className="py-2.5 px-3">
                                      <div className="h-3.5 w-3/4 rounded bg-muted animate-pulse" />
                                      <div className="h-2.5 w-1/2 rounded bg-muted/70 mt-1.5 animate-pulse" />
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <div className="h-3 w-8 mx-auto rounded bg-muted animate-pulse" />
                                    </td>
                                    <td className="py-2.5 px-3 text-right bg-blue-50/40 dark:bg-blue-950/20">
                                      <div className="h-3 w-20 ml-auto rounded bg-muted animate-pulse" />
                                    </td>
                                  </tr>
                                ))
                              ) : priceRows.length === 0 ? (
                                <tr className="h-[490px]">
                                  <td
                                    colSpan={3}
                                    className="py-8 px-6 text-center text-muted-foreground align-middle"
                                  >
                                    {!isDkiSelected && !activeSearchQuery ? (
                                      <div className="max-w-md mx-auto space-y-2">
                                        <p className="font-semibold text-foreground">
                                          Data SSH Resmi {selectedRegion?.regionName} Belum Tersedia di
                                          Portal Publik
                                        </p>
                                        <p className="text-xs leading-relaxed">
                                          Sistem tidak menggunakan angka estimasi/rumus. Admin dapat
                                          mengunggah file Excel SSH resmi Pemda{" "}
                                          {selectedRegion?.regionName} melalui menu{" "}
                                          <strong className="text-foreground">
                                            Katalog → Harga Acuan
                                          </strong>
                                          .
                                        </p>
                                      </div>
                                    ) : (
                                      "Tidak ada item yang cocok. Coba kata kunci lain (mis. semen, besi, beton, pipa, cat)."
                                    )}
                                  </td>
                                </tr>
                              ) : (
                                priceRows.map((row) => (
                                  <tr key={row.id} className="h-[49px] hover:bg-muted/30">
                                    <td className="py-2 px-3">
                                      <p
                                        className="font-semibold text-foreground truncate"
                                        title={row.name}
                                      >
                                        {row.name}
                                      </p>
                                      <p
                                        className="text-[11px] text-muted-foreground truncate"
                                        title={`${row.code} • ${row.meta}`}
                                      >
                                        {row.code} • {row.meta}
                                      </p>
                                    </td>
                                    <td className="py-2 px-3 text-center font-medium truncate">
                                      {row.unit}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-primary bg-blue-50/40 dark:bg-blue-950/20 whitespace-nowrap">
                                      {formatCurrency(row.officialPrice)}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>

                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between text-[11px] text-muted-foreground">
                          <span>
                            Total{" "}
                            <strong className="text-foreground">
                              {effectiveTotalItems.toLocaleString("id-ID")}
                            </strong>{" "}
                            item • Halaman{" "}
                            <strong className="text-foreground">{pricePage}</strong> dari{" "}
                            <strong className="text-foreground">
                              {effectiveTotalPages.toLocaleString("id-ID")}
                            </strong>
                            {activeSearchQuery ? ` (pencarian "${activeSearchQuery}")` : ""}
                          </span>

                          <div className="flex flex-wrap items-center gap-1 shrink-0">
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              aria-label="Halaman sebelumnya"
                              className="h-7 w-7"
                              disabled={pricePage <= 1 || loadingPrices}
                              onClick={() => setPricePage((p) => Math.max(1, p - 1))}
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </Button>

                            {pageNumberButtons.map((pageItem, idx) =>
                              pageItem === "..." ? (
                                <span
                                  key={`ellipsis-${idx}`}
                                  className="px-1.5 text-muted-foreground select-none"
                                >
                                  ...
                                </span>
                              ) : (
                                <Button
                                  key={pageItem}
                                  type="button"
                                  size="sm"
                                  variant={pageItem === pricePage ? "default" : "outline"}
                                  className="h-7 min-w-7 px-2 text-xs font-mono tabular-nums"
                                  disabled={loadingPrices}
                                  onClick={() => setPricePage(pageItem)}
                                >
                                  {pageItem}
                                </Button>
                              ),
                            )}

                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              aria-label="Halaman berikutnya"
                              className="h-7 w-7"
                              disabled={pricePage >= effectiveTotalPages || loadingPrices}
                              onClick={() =>
                                setPricePage((p) => Math.min(effectiveTotalPages, p + 1))
                              }
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {explorerTab === "estimator" && (
                      <div className="space-y-4">
                        {!selectedHsb ? (
                          <div className="py-10 text-center text-xs text-muted-foreground">
                            {loadingPublicData
                              ? "Memuat tarif HSB 2026..."
                              : "Data HSB publik belum tersedia saat ini."}
                          </div>
                        ) : (
                          <>
                            <div className="grid gap-3 sm:grid-cols-3">
                              <div className="sm:col-span-2 space-y-1">
                                <label
                                  htmlFor="explorer-hsb-select"
                                  className="text-xs font-medium text-muted-foreground"
                                >
                                  Tipe Bangunan (Acuan HSB DKI 2026)
                                </label>
                                <Select
                                  id="explorer-hsb-select"
                                  name="explorerHsbType"
                                  value={String(selectedHsb.id)}
                                  onChange={(e) => setSelectedHsbId(e.target.value)}
                                >
                                  {hsbData.map((item) => (
                                    <option key={item.id} value={String(item.id)}>
                                      {item.name}
                                    </option>
                                  ))}
                                </Select>
                              </div>
                              <div className="space-y-1">
                                <label
                                  htmlFor="explorer-area-input"
                                  className="text-xs font-medium text-muted-foreground"
                                >
                                  Luas Bangunan (m²)
                                </label>
                                <Input
                                  id="explorer-area-input"
                                  name="explorerAreaM2"
                                  type="number"
                                  min={1}
                                  max={100000}
                                  value={simAreaM2}
                                  onChange={(e) => setSimAreaM2(e.target.value)}
                                  className="font-mono tabular-nums"
                                />
                              </div>
                            </div>

                            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-2">
                              <div className="flex justify-between text-xs text-muted-foreground">
                                <span>Tarif Resmi HSB DKI ({selectedHsb.year})</span>
                                <span className="font-mono font-semibold text-foreground">
                                  {formatCurrency(selectedHsb.pricePerM2)} / m²
                                </span>
                              </div>
                              <div className="flex justify-between text-[11px] text-muted-foreground">
                                <span>Sumber Tarif</span>
                                <span className="font-medium text-foreground">
                                  API Bangun Jakarta (DCKTRP DKI)
                                </span>
                              </div>
                              <div className="border-t border-blue-200/80 dark:border-blue-900 pt-2 flex flex-wrap items-baseline justify-between gap-2">
                                <span className="text-xs font-semibold text-[#0f2b5c] dark:text-blue-200">
                                  Total HSB DKI ({parsedArea.toLocaleString("id-ID")} m²)
                                </span>
                                <span className="text-2xl font-bold font-mono tabular-nums text-primary">
                                  {formatCurrency(Math.round(selectedHsb.pricePerM2 * parsedArea))}
                                </span>
                              </div>
                            </div>

                            <div className="space-y-2 pt-1">
                              <p className="text-xs font-semibold text-foreground">
                                Perbandingan Tipe Bangunan HSB DKI 2026 (
                                {parsedArea.toLocaleString("id-ID")} m²)
                              </p>
                              <div className="overflow-x-auto rounded-lg border border-border/60">
                                <table className="w-full min-w-[440px] text-left text-xs">
                                  <thead className="bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60">
                                    <tr>
                                      <th className="py-2 px-3">Tipe Bangunan</th>
                                      <th className="py-2 px-3 text-right">Tarif DKI / m²</th>
                                      <th className="py-2 px-3 text-right">
                                        Total ({parsedArea.toLocaleString("id-ID")} m²)
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border/50 bg-background">
                                    {hsbData.slice(0, 6).map((item) => {
                                      const isSelected = item.id === selectedHsb.id;
                                      return (
                                        <tr
                                          key={item.id}
                                          className={cn(
                                            "hover:bg-muted/30",
                                            isSelected && "bg-blue-50/50 dark:bg-blue-950/25",
                                          )}
                                        >
                                          <td className="py-2 px-3 font-medium text-foreground">
                                            {item.name}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                                            {formatCurrency(item.pricePerM2)}
                                          </td>
                                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-primary whitespace-nowrap">
                                            {formatCurrency(
                                              Math.round(item.pricePerM2 * parsedArea),
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </Reveal>
          </div>
        </section>

        <section
          id="alur-kerja"
          className="scroll-mt-24 md:scroll-mt-16 lg:min-h-[calc(100vh-4rem)] lg:flex lg:flex-col lg:justify-between"
        >
          <div className="flex-1 flex flex-col justify-center py-12 sm:py-16 lg:py-16">
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 space-y-6">
              <Reveal className="max-w-2xl space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Alur Kerja Terstandar
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  Empat Tahap Penyusunan hingga Pengendalian RAB
                </h2>
              </Reveal>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {WORKFLOW_STEPS.map((item, idx) => (
                  <Reveal key={item.step} delayMs={idx * 70}>
                    <div className="h-full rounded-xl border border-border bg-card p-5 space-y-2.5">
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
          </div>

          <div className="bg-[#0f2b5c] text-white">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1.5 max-w-2xl">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Akses Ruang Kerja RAB Management System
                </h2>
                <p className="text-sm text-blue-100/85">
                  Masuk dengan akun administrator terdaftar untuk mengelola katalog, menyusun AHSP,
                  memfinalisasi RAB proyek, dan memantau realisasi anggaran.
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
          </div>
        </section>
      </main>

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
