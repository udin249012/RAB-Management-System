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
    description: "Ringkasan RAB dan total estimasi anggaran",
    icon: LayoutDashboard,
  },
  {
    path: "/projects",
    label: "Daftar RAB",
    description: "Kelola daftar RAB dan rincian item per divisi",
    icon: FolderKanban,
  },
  {
    path: "/catalog",
    label: "Master Harga",
    description: "Master barang, peralatan, upah, jasa, dan harga acuan Jabodetabek",
    icon: Package,
  },
  {
    path: "/settings",
    label: "Pengaturan",
    description: "Profil administrator dan identitas perusahaan",
    icon: Settings,
  },
];
