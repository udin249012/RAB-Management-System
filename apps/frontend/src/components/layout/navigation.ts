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
    description: "Ringkasan proyek kerja dan estimasi anggaran material",
    icon: LayoutDashboard,
  },
  {
    path: "/projects",
    label: "Proyek Kerja",
    description: "Kelola proyek kerja dan input kebutuhan material langsung dari katalog",
    icon: FolderKanban,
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
