import { MaterialCategoryGroup } from "@rab/shared-types";

export interface OfficeUnitSeed {
  id: string;
  code: string;
  name: string;
  symbol: string;
}

export interface OfficeMaterialCategorySeed {
  id: string;
  code: string;
  name: string;
  group: MaterialCategoryGroup;
}

export const OFFICE_STARTER_CATEGORIES: OfficeMaterialCategorySeed[] = [
  {
    id: "cat-perlengkapan-kantor",
    code: "KAT-PKT",
    name: "Perlengkapan Kantor",
    group: MaterialCategoryGroup.SUPPLIES,
  },
  {
    id: "cat-peralatan-elektronik",
    code: "KAT-ELK",
    name: "Peralatan Elektronik",
    group: MaterialCategoryGroup.EQUIPMENT,
  },
  {
    id: "cat-komputer-it",
    code: "KAT-KIT",
    name: "Komputer & IT",
    group: MaterialCategoryGroup.EQUIPMENT,
  },
  {
    id: "cat-furniture",
    code: "KAT-FRN",
    name: "Furniture",
    group: MaterialCategoryGroup.MATERIAL,
  },
  {
    id: "cat-atk",
    code: "KAT-ATK",
    name: "ATK (Alat Tulis Kantor)",
    group: MaterialCategoryGroup.SUPPLIES,
  },
  {
    id: "cat-material",
    code: "KAT-MAT",
    name: "Material",
    group: MaterialCategoryGroup.MATERIAL,
  },
  {
    id: "cat-peralatan-kerja",
    code: "KAT-PKJ",
    name: "Peralatan Kerja",
    group: MaterialCategoryGroup.EQUIPMENT,
  },
  {
    id: "cat-jasa",
    code: "KAT-JSA",
    name: "Jasa",
    group: MaterialCategoryGroup.SUPPORTING,
  },
  {
    id: "cat-lainnya",
    code: "KAT-LNY",
    name: "Lainnya",
    group: MaterialCategoryGroup.SUPPORTING,
  },
];

export const OFFICE_STARTER_UNITS: OfficeUnitSeed[] = [
  { id: "unit-bh", code: "BH", name: "Buah", symbol: "bh" },
  { id: "unit-unit", code: "UNIT", name: "Unit", symbol: "unit" },
  { id: "unit-set", code: "SET", name: "Set", symbol: "set" },
  { id: "unit-paket", code: "PKT", name: "Paket", symbol: "paket" },
  { id: "unit-pcs", code: "PCS", name: "Pcs", symbol: "pcs" },
  { id: "unit-box", code: "BOX", name: "Box", symbol: "box" },
  { id: "unit-rim", code: "RIM", name: "Rim", symbol: "rim" },
  { id: "unit-roll", code: "ROLL", name: "Roll", symbol: "roll" },
  { id: "unit-m1", code: "M", name: "Meter", symbol: "m" },
  { id: "unit-m2", code: "M2", name: "Meter Persegi", symbol: "m²" },
  { id: "unit-m3", code: "M3", name: "Meter Kubik", symbol: "m³" },
  { id: "unit-kg", code: "KG", name: "Kilogram", symbol: "kg" },
  { id: "unit-liter", code: "LTR", name: "Liter", symbol: "liter" },
  { id: "unit-lembar", code: "LBR", name: "Lembar", symbol: "lembar" },
  { id: "unit-jam", code: "JAM", name: "Jam", symbol: "jam" },
  { id: "unit-hari", code: "HARI", name: "Hari", symbol: "hari" },
  { id: "unit-bulan", code: "BLN", name: "Bulan", symbol: "bulan" },
  { id: "unit-ls", code: "LS", name: "Lumpsum", symbol: "ls" },
];
