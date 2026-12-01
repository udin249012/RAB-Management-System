import { MaterialCategoryGroup, PriceSource, WorkCategoryType } from "@rab/shared-types";

export const MATERIAL_GROUP_LABELS: Record<MaterialCategoryGroup, string> = {
  [MaterialCategoryGroup.MATERIAL]: "Barang & Perlengkapan Utama",
  [MaterialCategoryGroup.EQUIPMENT]: "Peralatan & Perangkat IT",
  [MaterialCategoryGroup.SUPPLIES]: "Perlengkapan & Sarana",
  [MaterialCategoryGroup.SUPPORTING]: "Bahan Pendukung & Aksesoris",
};

export const PRICE_SOURCE_LABELS: Record<PriceSource, string> = {
  [PriceSource.SURVEY]: "Survei Harga",
  [PriceSource.VENDOR_QUOTE]: "Penawaran Vendor",
  [PriceSource.MANUAL]: "Input Manual",
};

export const WORK_TYPE_LABELS: Record<WorkCategoryType, string> = {
  [WorkCategoryType.CONSTRUCTION]: "Renovasi & Tata Ruang",
  [WorkCategoryType.INSTALLATION]: "Instalasi Jaringan & Listrik",
  [WorkCategoryType.TECHNICAL_SERVICE]: "Jasa Teknis Rekanan",
  [WorkCategoryType.LABOR]: "Tenaga Kerja & Teknisi",
  [WorkCategoryType.MAINTENANCE]: "Pemeliharaan Fasilitas Kantor",
  [WorkCategoryType.OTHER]: "Jasa & Layanan Lainnya",
};
