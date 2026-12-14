import {
  Calculator,
  FolderKanban,
  LayoutDashboard,
  Package,
  Settings,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const MAIN_NAV_ITEMS: NavItem[] = [
  {
    path: "/dashboard",
    label: "Dashboard",
    description: "Ringkasan proyek RAB dan serapan anggaran",
    icon: LayoutDashboard,
  },
  {
    path: "/projects",
    label: "Daftar RAB",
    description: "Kelola proyek dan rincian RAB per divisi pekerjaan",
    icon: FolderKanban,
  },
  {
    path: "/catalog",
    label: "Master Harga",
    description: "Master barang, peralatan, upah, jasa, dan harga acuan Jabodetabek",
    icon: Package,
  },
  {
    path: "/ahsp",
    label: "Analisis AHSP",
    description: "Susun koefisien tenaga, bahan, dan alat berbasis SNI & HSP DKI",
    icon: Calculator,
  },
  {
    path: "/monitoring",
    label: "Monitoring Realisasi",
    description: "Pantau realisasi biaya aktual terhadap pagu RAB proyek",
    icon: TrendingUp,
  },
  {
    path: "/settings",
    label: "Pengaturan",
    description: "Profil administrator dan identitas perusahaan",
    icon: Settings,
  },
];
