import {
  FolderKanban,
  LayoutDashboard,
  Package,
  Settings,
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
    description: "Ringkasan RAB kantor dan estimasi anggaran barang",
    icon: LayoutDashboard,
  },
  {
    path: "/projects",
    label: "Daftar RAB",
    description: "Kelola daftar RAB kantor dan input kebutuhan barang langsung dari katalog",
    icon: FolderKanban,
  },
  {
    path: "/catalog",
    label: "Katalog Barang",
    description: "Master data barang, perlengkapan kantor, harga satuan, kategori, dan satuan",
    icon: Package,
  },
  {
    path: "/settings",
    label: "Pengaturan",
    description: "Profil administrator dan identitas perusahaan",
    icon: Settings,
  },
];
