import {
  MaterialCategoryGroup,
  PriceSource,
  WorkCategoryType,
  type MaterialCategory,
  type Unit,
} from "@rab/shared-types";

export const MATERIAL_GROUP_LABELS: Record<MaterialCategoryGroup, string> = {
  [MaterialCategoryGroup.MATERIAL]: "Barang & Perlengkapan Utama",
  [MaterialCategoryGroup.EQUIPMENT]: "Peralatan & Perangkat IT",
  [MaterialCategoryGroup.SERVICE]: "Jasa & Tenaga Kerja",
  [MaterialCategoryGroup.SUPPLIES]: "Perlengkapan & Sarana",
  [MaterialCategoryGroup.SUPPORTING]: "Bahan Pendukung & Aksesoris",
};

export const PRICE_SOURCE_LABELS: Record<PriceSource, string> = {
  [PriceSource.SURVEY]: "Survei Harga",
  [PriceSource.VENDOR_QUOTE]: "Penawaran Vendor",
  [PriceSource.MANUAL]: "Input Manual",
};

const CATEGORY_DISPLAY_ORDER = [
  "perlengkapan kantor",
  "peralatan elektronik",
  "komputer & it",
  "furniture",
  "material",
  "peralatan kerja",
  "jasa",
  "lainnya",
];

const UNIT_DISPLAY_ORDER = [
  "buah",
  "unit",
  "set",
  "paket",
  "pcs",
  "box",
  "roll",
  "meter",
  "meter persegi",
  "meter kubik",
  "kilogram",
  "liter",
  "lembar",
  "jam",
  "hari",
  "bulan",
  "lumpsum",
];

export function formatUnitOptionLabel(unit: Pick<Unit, "name" | "symbol">): string {
  const name = unit.name.trim();
  const symbol = unit.symbol.trim();
  if (!symbol || name.toLowerCase() === symbol.toLowerCase()) {
    return name;
  }
  return `${name} (${symbol})`;
}

export function sortCategoriesForCatalog(categories: MaterialCategory[]): MaterialCategory[] {
  return [...categories].sort((a, b) => {
    const idxA = CATEGORY_DISPLAY_ORDER.indexOf(a.name.trim().toLowerCase());
    const idxB = CATEGORY_DISPLAY_ORDER.indexOf(b.name.trim().toLowerCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name, "id");
  });
}

export function sortUnitsForCatalog(units: Unit[]): Unit[] {
  return [...units].sort((a, b) => {
    const idxA = UNIT_DISPLAY_ORDER.indexOf(a.name.trim().toLowerCase());
    const idxB = UNIT_DISPLAY_ORDER.indexOf(b.name.trim().toLowerCase());
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name, "id");
  });
}

export const WORK_TYPE_LABELS: Record<WorkCategoryType, string> = {
  [WorkCategoryType.CONSTRUCTION]: "Renovasi & Tata Ruang",
  [WorkCategoryType.INSTALLATION]: "Instalasi Jaringan & Listrik",
  [WorkCategoryType.TECHNICAL_SERVICE]: "Jasa Teknis Rekanan",
  [WorkCategoryType.LABOR]: "Tenaga Kerja & Teknisi",
  [WorkCategoryType.MAINTENANCE]: "Pemeliharaan Fasilitas Kantor",
  [WorkCategoryType.OTHER]: "Jasa & Layanan Lainnya",
};
