import {
  FolderKanban,
  LayoutDashboard,
  Package,
  Settings,
  Wallet,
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
    description: "Ringkasan proyek kerja dan estimasi anggaran material",
    icon: LayoutDashboard,
  },
  {
    path: "/projects",
    label: "Proyek Kerja",
    description: "Kelola proyek kerja, anggaran kebutuhan, dan biaya proyek kantor",
    icon: FolderKanban,
  },
  {
    path: "/monitoring",
    label: "Realisasi Biaya",
    description: "Catat pengeluaran uang aktual dan pantau sisa anggaran kantor",
    icon: Wallet,
  },
  {
    path: "/catalog",
    label: "Katalog Material",
    description: "Master data material, harga satuan, kategori, dan spesifikasi",
    icon: Package,
  },
  {
    path: "/settings",
    label: "Pengaturan",
    description: "Profil administrator dan identitas perusahaan",
    icon: Settings,
  },
];
