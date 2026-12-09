import { gunzipSync } from "node:zlib";
import ExcelJS from "exceljs";
import {
  AhspComponentType,
  MaterialCategoryGroup,
  PriceSource,
  WorkCategoryType,
  type AdminUser,
  type BangunJakartaCatalogItem,
  type BangunJakartaHsbItem,
  type BangunJakartaHspCategory,
  type BangunJakartaHspComponent,
  type BangunJakartaHspDetail,
  type BangunJakartaHspItem,
  type CopyBangunJakartaHspResult,
  type CopyReferenceMaterialsResult,
  type JabodetabekPublicOverview,
  type JabodetabekWageBenchmark,
  type PaginationMeta,
  type RegionalPriceEntry,
  type RegionalPriceImportResult,
  type RegionalPriceItemGroup,
  type RegionalSshRegionSummary,
} from "@rab/shared-types";
import type {
  BangunJakartaCatalogQuery,
  BangunJakartaHspQuery,
  CopyReferenceMaterialsInput,
  RegionalPriceCreateInput,
  RegionalPriceListQuery,
  RegionalPriceUpdateInput,
} from "@rab/shared-validation";
import { FIRESTORE_COLLECTIONS } from "../../config/collections.js";
import { getFirestoreDb } from "../../config/firebase.js";
import { activityLogService } from "../../services/activityLog.service.js";
import { AppError } from "../../utils/AppError.js";
import { paginateArray } from "../../utils/pagination.js";
import { ahspRepository } from "../ahsp/ahsp.repository.js";
import { ahspService } from "../ahsp/ahsp.service.js";
import {
  materialCategoryRepository,
  materialRepository,
  unitRepository,
  workCategoryRepository,
  workItemRepository,
} from "../catalog/catalog.repository.js";
import { regionalPriceRepository } from "./priceReferences.repository.js";
import { OFFICIAL_BODETABEK_SSH_GZ_B64 } from "./data/officialBodetabekSsh.gz.js";

interface CompactOfficialSshRow {
  r: string;
  g: RegionalPriceItemGroup;
  c: string;
  n: string;
  u: string;
  p: number;
  y: number;
  s: string;
}

let cachedOfficialBaseline: RegionalPriceEntry[] | null = null;

function getOfficialBodetabekBaseline(): RegionalPriceEntry[] {
  if (cachedOfficialBaseline) return cachedOfficialBaseline;
  const rawJson = gunzipSync(Buffer.from(OFFICIAL_BODETABEK_SSH_GZ_B64, "base64")).toString("utf-8");
  const parsed = JSON.parse(rawJson) as CompactOfficialSshRow[];
  cachedOfficialBaseline = parsed.map((row, idx) => ({
    id: `jdih-bpk-${idx + 1}`,
    regionName: row.r,
    itemGroup: row.g,
    code: row.c,
    name: row.n,
    unitSymbol: row.u,
    unitPrice: row.p,
    year: row.y,
    sourceDocument: row.s,
    notes: "Sumber resmi JDIH BPK RI (peraturan.bpk.go.id)",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    createdBy: "system-jdih-bpk",
    updatedBy: "system-jdih-bpk",
  }));
  return cachedOfficialBaseline;
}

const BANGUN_JAKARTA_BASE_URL = "https://dcktrp.jakarta.go.id/bangunjakarta/portal/api";
const CATEGORY_CACHE_TTL_MS = 10 * 60 * 1000;
const PUBLIC_HSB_CACHE_TTL_MS = 60 * 60 * 1000;

const JABODETABEK_UMK_2026: JabodetabekWageBenchmark[] = [
  {
    regionName: "Kota Bekasi",
    shortLabel: "Kota Bekasi",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5999443,
    dailyWageEstimate: Math.round(5999443 / 25),
    sshRegulation: "Perwali Bekasi No. 28 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kab. Bekasi",
    shortLabel: "Kab. Bekasi",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5938885,
    dailyWageEstimate: Math.round(5938885 / 25),
    sshRegulation: "SK UMK Jabar 2026 (SSH via Upload Excel)",
  },
  {
    regionName: "DKI Jakarta",
    shortLabel: "DKI Jakarta",
    province: "DKI Jakarta",
    wageType: "UMP",
    monthlyWage: 5729876,
    dailyWageEstimate: Math.round(5729876 / 25),
    sshRegulation: "API Live Bangun Jakarta (DCKTRP DKI 2026)",
  },
  {
    regionName: "Kota Depok",
    shortLabel: "Kota Depok",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5522662,
    dailyWageEstimate: Math.round(5522662 / 25),
    sshRegulation: "Perwali Depok No. 19 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kota Bogor",
    shortLabel: "Kota Bogor",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5437203,
    dailyWageEstimate: Math.round(5437203 / 25),
    sshRegulation: "SK UMK Jabar 2026 (SSH via Upload Excel)",
  },
  {
    regionName: "Kota Tangerang",
    shortLabel: "Kota Tangerang",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5399406,
    dailyWageEstimate: Math.round(5399406 / 25),
    sshRegulation: "Perwali Tangerang No. 8 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kota Tangerang Selatan",
    shortLabel: "Tangsel",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5247870,
    dailyWageEstimate: Math.round(5247870 / 25),
    sshRegulation: "Perwali Tangsel No. 25 Tahun 2024 (JDIH BPK RI)",
  },
  {
    regionName: "Kab. Tangerang",
    shortLabel: "Kab. Tangerang",
    province: "Banten",
    wageType: "UMK",
    monthlyWage: 5210377,
    dailyWageEstimate: Math.round(5210377 / 25),
    sshRegulation: "Perbup Tangerang No. 68 Tahun 2025 (JDIH BPK RI)",
  },
  {
    regionName: "Kab. Bogor",
    shortLabel: "Kab. Bogor",
    province: "Jawa Barat",
    wageType: "UMK",
    monthlyWage: 5161769,
    dailyWageEstimate: Math.round(5161769 / 25),
    sshRegulation: "Perbup Bogor No. 17 Tahun 2025 (JDIH BPK RI)",
  },
];

// Official Bangun Jakarta (DCKTRP DKI) 2026 HSB snapshot used only if upstream times out
const FALLBACK_DKI_HSB_2026: BangunJakartaHsbItem[] = [
  {
    id: 973,
    name: "Pagar Depan Gedung Negara",
    year: "2026",
    areaM2: 18,
    pricePerM2: 3762555.56,
    totalPrice: 67725981.9,
  },
  {
    id: 972,
    name: "Pagar Belakang Rumah Negara",
    year: "2026",
    areaM2: 36,
    pricePerM2: 2488031.55,
    totalPrice: 89569135.83,
  },
  {
    id: 971,
    name: "Pagar Belakang Gedung Negara",
    year: "2026",
    areaM2: 36,
    pricePerM2: 2499621.22,
    totalPrice: 89986364.07,
  },
  {
    id: 951,
    name: "Rumah Negara Tipe A",
    year: "2026",
    areaM2: 280.42,
    pricePerM2: 7050406.61,
    totalPrice: 1977075021.59,
  },
  {
    id: 931,
    name: "Rumah Negara Tipe B",
    year: "2026",
    areaM2: 127.28,
    pricePerM2: 6787303.58,
    totalPrice: 863887536.33,
  },
  {
    id: 913,
    name: "Rumah Negara Tipe C/D/E",
    year: "2026",
    areaM2: 75.91,
    pricePerM2: 6170001.7,
    totalPrice: 468364829.21,
  },
  {
    id: 571,
    name: "Gedung Negara Tidak Sederhana",
    year: "2026",
    areaM2: 1188.82,
    pricePerM2: 7241587.46,
    totalPrice: 8608943746.59,
  },
  {
    id: 551,
    name: "Gedung Negara Sederhana",
    year: "2026",
    areaM2: 340.45,
    pricePerM2: 6682341.02,
    totalPrice: 2275002757.54,
  },
  {
    id: 431,
    name: "Rumah Tinggal 2 Lantai Model A",
    year: "2026",
    areaM2: 99,
    pricePerM2: 9764186.33,
    totalPrice: 966654446.81,
  },
  {
    id: 351,
    name: "Rumah Tinggal 1 Lantai Model A",
    year: "2026",
    areaM2: 101.59,
    pricePerM2: 9335431.55,
    totalPrice: 948386490.76,
  },
];

interface BjRawHsbItem {
  id: number;
  nama?: string;
  tahun?: string | number | null;
  luas_bangunan?: string | number | null;
  total_harga_satuan?: string | number | null;
  total_harga?: string | number | null;
}

interface BjPaginatedEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: {
    current_page?: number;
    total?: number;
    perPage?: number;
    lastPage?: number;
    data?: T[];
  };
}

interface BjRawCatalogItem {
  id: number;
  nama?: string;
  merk?: string | null;
  vendor?: string | null;
  no_telp?: string | null;
  kategori?: string | null;
  jenis?: string | null;
  satuan?: string | null;
  area?: string | null;
  wilayah?: string | null;
  harga?: string | number | null;
  tanggal?: string | number | null;
}

interface BjRawHspItem {
  id: number;
  pekerjaan?: string;
  reference?: string | null;
  total_harga_semua?: string | number | null;
  profit?: string | number | null;
  presentase_profit?: string | number | null;
  parent_pekerjaan?: { id?: number; nama?: string } | null;
  satuan?: { id?: number; nama?: string } | null;
}

interface BjRawHspDetailComponent {
  id: number;
  koefisien?: string | number | null;
  kode_material?: string | null;
  harga_satuan?: string | number | null;
  total_harga?: string | number | null;
  material?: { id?: number; nama_material?: string } | null;
  satuan?: { id?: number; nama?: string } | null;
}

interface BjRawHspDetail extends BjRawHspItem {
  kategori_material?: Array<{
    kategori_material_id?: number;
    kategori_material_nama?: string;
    total_harga?: string | number | null;
    detail?: BjRawHspDetailComponent[];
  }>;
}

function parseNumeric(value: string | number | null | undefined, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value !== "string") return fallback;
  const cleaned = value.trim();
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sanitizeCodePart(raw: string, fallback: string, maxLength = 24): string {
  const normalized = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength);
  return normalized || fallback;
}

function normalizeUnitCode(symbol: string): string {
  const cleaned = symbol
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 12);
  return cleaned || "UNIT";
}

function cleanText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "-") return undefined;
  return trimmed;
}

function getExcelCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    return String(val).trim();
  }
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "object") {
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((r) => r.text ?? "")
        .join("")
        .trim();
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text.trim();
    }
  }
  return String(cell.text ?? "").trim();
}

function parseExcelPrice(cell: ExcelJS.Cell): number {
  const val = cell.value;
  if (typeof val === "number") return val;
  if (val && typeof val === "object" && "result" in val && typeof val.result === "number") {
    return val.result;
  }
  const raw = getExcelCellText(cell)
    .replace(/rp/gi, "")
    .replace(/\s+/g, "")
    .replace(/\./g, "")
    .replace(/,/g, ".");
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function parseItemGroup(raw: string): RegionalPriceItemGroup {
  const norm = raw.trim().toUpperCase();
  if (norm === "UPAH" || norm.includes("TENAGA") || norm.includes("LABOR")) return "UPAH";
  if (norm === "ALAT" || norm.includes("PERALATAN") || norm.includes("EQUIP")) return "ALAT";
  if (norm === "PEKERJAAN" || norm.includes("HSPK") || norm.includes("AHSP")) return "PEKERJAAN";
  return "MATERIAL";
}

function normalizeRegionalKey(regionName: string, code: string, name: string): string {
  return `${regionName.trim().toLowerCase()}::${code.trim().toLowerCase() || name.trim().toLowerCase()}`;
}

export class PriceReferencesService {
  private cachedCategories: { fetchedAt: number; items: BangunJakartaHspCategory[] } | null = null;
  private cachedPublicBangunJakarta: {
    fetchedAt: number;
    dkiHsb: BangunJakartaHsbItem[];
    sampleMaterials: BangunJakartaCatalogItem[];
    sampleHsp: BangunJakartaHspItem[];
  } | null = null;

  async getPublicJabodetabekOverview(): Promise<JabodetabekPublicOverview> {
    let dkiHsb: BangunJakartaHsbItem[] = [];
    let sampleMaterials: BangunJakartaCatalogItem[] = [];
    let sampleHsp: BangunJakartaHspItem[] = [];

    if (
      this.cachedPublicBangunJakarta &&
      this.cachedPublicBangunJakarta.dkiHsb.length > 0 &&
      Date.now() - this.cachedPublicBangunJakarta.fetchedAt < PUBLIC_HSB_CACHE_TTL_MS
    ) {
      ({ dkiHsb, sampleMaterials, sampleHsp } = this.cachedPublicBangunJakarta);
    } else {
      const [hsbRes, matRes, hspRes] = await Promise.all([
        this.fetchBangunJakartaJson<BjPaginatedEnvelope<BjRawHsbItem>>("hsb", {
          page: 1,
          limit: 15,
        })
          .then((val) => ({ ok: true as const, value: val }))
          .catch(() => ({ ok: false as const })),
        this.listBangunJakartaCatalog({
          sourceMode: "survey",
          page: 1,
          limit: 8,
        })
          .then((val) => ({ ok: true as const, value: val }))
          .catch(() => ({ ok: false as const })),
        this.listBangunJakartaHsp({
          page: 1,
          limit: 8,
        })
          .then((val) => ({ ok: true as const, value: val }))
          .catch(() => ({ ok: false as const })),
      ]);

      if (hsbRes.ok) {
        dkiHsb = (hsbRes.value.data?.data ?? [])
          .map((row) => ({
            id: row.id,
            name: (row.nama ?? "").replace(/\s+/g, " ").trim() || `Bangunan #${row.id}`,
            year: String(row.tahun ?? "2026").trim() || "2026",
            areaM2: parseNumeric(row.luas_bangunan, 0),
            pricePerM2: parseNumeric(row.total_harga_satuan, 0),
            totalPrice: parseNumeric(row.total_harga, 0),
          }))
          .filter((item) => item.pricePerM2 > 0);
      }

      sampleMaterials = matRes.ok
        ? matRes.value.items
        : (this.cachedPublicBangunJakarta?.sampleMaterials ?? []);
      sampleHsp = hspRes.ok
        ? hspRes.value.items
        : (this.cachedPublicBangunJakarta?.sampleHsp ?? []);

      if (dkiHsb.length > 0) {
        this.cachedPublicBangunJakarta = {
          fetchedAt: Date.now(),
          dkiHsb,
          sampleMaterials,
          sampleHsp,
        };
      } else {
        dkiHsb =
          this.cachedPublicBangunJakarta && this.cachedPublicBangunJakarta.dkiHsb.length > 0
            ? this.cachedPublicBangunJakarta.dkiHsb
            : FALLBACK_DKI_HSB_2026;
      }
    }

    let regionalSshSummary: RegionalSshRegionSummary[] = [];
    try {
      const allRegional = await this.getMergedRegionalPrices();
      const grouped = new Map<
        string,
        {
          itemCount: number;
          latestYear: number;
          materialCount: number;
          workCount: number;
          equipmentCount: number;
          laborCount: number;
        }
      >();
      for (const entry of allRegional) {
        const key = entry.regionName.trim();
        if (!key) continue;
        const curr = grouped.get(key) ?? {
          itemCount: 0,
          latestYear: entry.year,
          materialCount: 0,
          workCount: 0,
          equipmentCount: 0,
          laborCount: 0,
        };
        curr.itemCount += 1;
        curr.latestYear = Math.max(curr.latestYear, entry.year);
        if (entry.itemGroup === "PEKERJAAN") curr.workCount += 1;
        else if (entry.itemGroup === "ALAT") curr.equipmentCount += 1;
        else if (entry.itemGroup === "UPAH") curr.laborCount += 1;
        else curr.materialCount += 1;
        grouped.set(key, curr);
      }
      regionalSshSummary = Array.from(grouped.entries())
        .map(([regionName, info]) => ({
          regionName,
          itemCount: info.itemCount,
          latestYear: info.latestYear,
          materialCount: info.materialCount,
          workCount: info.workCount,
          equipmentCount: info.equipmentCount,
          laborCount: info.laborCount,
        }))
        .sort((a, b) => b.itemCount - a.itemCount);
    } catch {
      regionalSshSummary = [];
    }

    return {
      umk2026: JABODETABEK_UMK_2026,
      dkiHsb,
      sampleMaterials,
      sampleHsp,
      regionalSshSummary,
      updatedAt: new Date().toISOString(),
    };
  }

  private async fetchBangunJakartaJson<T>(
    path: string,
    params: Record<string, string | number | undefined>,
  ): Promise<T> {
    const url = new URL(`${BANGUN_JAKARTA_BASE_URL}/${path.replace(/^\/+/, "")}`);
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && String(val).trim() !== "") {
        url.searchParams.set(key, String(val).trim());
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(
          `Portal Bangun Jakarta mengembalikan status HTTP ${response.status}. Coba beberapa saat lagi.`,
          502,
          "BANGUN_JAKARTA_UPSTREAM_ERROR",
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        "Gagal menghubungi portal Bangun Jakarta DKI. Periksa koneksi jaringan atau coba lagi.",
        502,
        "BANGUN_JAKARTA_UNREACHABLE",
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async listBangunJakartaCatalog(
    query: BangunJakartaCatalogQuery,
  ): Promise<{ items: BangunJakartaCatalogItem[]; meta: PaginationMeta }> {
    const payload = await this.fetchBangunJakartaJson<BjPaginatedEnvelope<BjRawCatalogItem>>(
      "katalog",
      {
        limit: query.limit,
        page: query.page,
        search: query.search,
        vendor: query.sourceMode === "survey" ? "hasilsurvei" : undefined,
        kategori_material_id: query.kategoriMaterialId,
      },
    );

    const rawRows = payload.data?.data ?? [];
    const total = Number(payload.data?.total ?? rawRows.length);
    const currentPage = Number(payload.data?.current_page ?? query.page);
    const limit = Number(payload.data?.perPage ?? query.limit);
    const totalPages = Math.max(1, Number(payload.data?.lastPage ?? Math.ceil(total / limit)));

    const items: BangunJakartaCatalogItem[] = rawRows.map((row) => ({
      id: row.id,
      name: (row.nama ?? "").trim() || `Item #${row.id}`,
      brand: cleanText(row.merk),
      vendor: cleanText(row.vendor),
      vendorPhone: cleanText(row.no_telp),
      category: cleanText(row.kategori) ?? "Material",
      subCategory: cleanText(row.jenis),
      unit: cleanText(row.satuan) ?? "Unit",
      area: cleanText(row.area),
      region: cleanText(row.wilayah),
      unitPrice: parseNumeric(row.harga, 0),
      year: String(row.tanggal ?? "2026").trim() || "2026",
      sourceMode: query.sourceMode,
    }));

    return {
      items,
      meta: {
        page: currentPage,
        limit,
        total,
        totalPages,
      },
    };
  }

  async listBangunJakartaHspCategories(): Promise<BangunJakartaHspCategory[]> {
    if (
      this.cachedCategories &&
      Date.now() - this.cachedCategories.fetchedAt < CATEGORY_CACHE_TTL_MS
    ) {
      return this.cachedCategories.items;
    }

    const payload = await this.fetchBangunJakartaJson<
      BjPaginatedEnvelope<{ id: number; nama?: string; description?: string }>
    >("parent-pekerjaan", { limit: 50 });

    const items: BangunJakartaHspCategory[] = (payload.data?.data ?? []).map((row) => ({
      id: row.id,
      name: (row.nama ?? "").trim() || `Divisi #${row.id}`,
      description: cleanText(row.description),
    }));

    this.cachedCategories = { fetchedAt: Date.now(), items };
    return items;
  }

  async listBangunJakartaHsp(
    query: BangunJakartaHspQuery,
  ): Promise<{ items: BangunJakartaHspItem[]; meta: PaginationMeta }> {
    const payload = await this.fetchBangunJakartaJson<BjPaginatedEnvelope<BjRawHspItem>>("hsp", {
      page: query.page,
      limit: query.limit,
      search: query.search,
      parent_pekerjaan_id: query.parentPekerjaanId,
    });

    const rawRows = payload.data?.data ?? [];
    const total = Number(payload.data?.total ?? rawRows.length);
    const currentPage = Number(payload.data?.current_page ?? query.page);
    const limit = Number(payload.data?.perPage ?? query.limit);
    const totalPages = Math.max(1, Number(payload.data?.lastPage ?? Math.ceil(total / limit)));

    const items: BangunJakartaHspItem[] = rawRows.map((row) => ({
      id: row.id,
      name: (row.pekerjaan ?? "").trim() || `Pekerjaan #${row.id}`,
      reference: cleanText(row.reference) ?? "Bangun Jakarta DKI",
      categoryId: row.parent_pekerjaan?.id,
      categoryName: cleanText(row.parent_pekerjaan?.nama) ?? "Umum",
      unit: cleanText(row.satuan?.nama) ?? "Ls",
      totalPrice: parseNumeric(row.total_harga_semua, 0),
      profitAmount: parseNumeric(row.profit, 0),
      profitPercent: parseNumeric(row.presentase_profit, 0),
    }));

    return {
      items,
      meta: {
        page: currentPage,
        limit,
        total,
        totalPages,
      },
    };
  }

  async getBangunJakartaHspDetail(hspId: number): Promise<BangunJakartaHspDetail> {
    const payload = await this.fetchBangunJakartaJson<{
      success?: boolean;
      data?: BjRawHspDetail;
    }>("hsp", { id: hspId });

    const raw = payload.data;
    if (!raw || !raw.id) {
      throw new AppError("Detail HSP Bangun Jakarta tidak ditemukan", 404, "NOT_FOUND");
    }

    const components: BangunJakartaHspComponent[] = [];
    let directTotal = 0;

    for (const group of raw.kategori_material ?? []) {
      const groupName = (group.kategori_material_nama ?? "").toLowerCase();
      const categoryType: "LABOR" | "MATERIAL" | "EQUIPMENT" = groupName.includes("tenaga")
        ? "LABOR"
        : groupName.includes("alat")
          ? "EQUIPMENT"
          : "MATERIAL";

      for (const item of group.detail ?? []) {
        const coefficient = parseNumeric(item.koefisien, 0);
        // Bangun Jakarta API stores base unit rate in `total_harga` and `coefficient * rate` in `harga_satuan`.
        const unitPrice = parseNumeric(item.total_harga, 0);
        const subtotal = parseNumeric(item.harga_satuan, coefficient * unitPrice);
        if (coefficient <= 0 || unitPrice <= 0) continue;

        directTotal += subtotal;
        components.push({
          id: item.id,
          code: cleanText(item.kode_material),
          name: cleanText(item.material?.nama_material) ?? `Komponen #${item.id}`,
          categoryType,
          unit: cleanText(item.satuan?.nama) ?? (categoryType === "LABOR" ? "OH" : "Unit"),
          coefficient,
          unitPrice,
          subtotal,
        });
      }
    }

    return {
      id: raw.id,
      name: (raw.pekerjaan ?? "").trim() || `Pekerjaan #${raw.id}`,
      reference: cleanText(raw.reference) ?? "Bangun Jakarta DKI",
      categoryId: raw.parent_pekerjaan?.id,
      categoryName: cleanText(raw.parent_pekerjaan?.nama) ?? "Umum",
      unit: cleanText(raw.satuan?.nama) ?? "Ls",
      totalPrice: parseNumeric(raw.total_harga_semua, directTotal),
      profitAmount: parseNumeric(raw.profit, 0),
      profitPercent: parseNumeric(raw.presentase_profit, 0),
      directTotal: Math.round(directTotal * 100) / 100,
      components,
    };
  }

  private async ensureUnit(symbolRaw: string, actorUid: string): Promise<{ id: string; symbol: string }> {
    const symbol = symbolRaw.trim() || "Unit";
    const allUnits = await unitRepository.findAll();
    const symLower = symbol.toLowerCase();
    const normCode = normalizeUnitCode(symbol);

    const existing = allUnits.find(
      (u) =>
        u.symbol.trim().toLowerCase() === symLower ||
        u.code.trim().toUpperCase() === normCode ||
        u.name.trim().toLowerCase() === symLower,
    );
    if (existing) return { id: existing.id, symbol: existing.symbol };

    const uniqueCode = allUnits.some((u) => u.code.toUpperCase() === normCode)
      ? `${normCode.slice(0, 8)}${allUnits.length + 1}`
      : normCode;

    const created = await unitRepository.create(
      {
        code: uniqueCode,
        name: symbol,
        symbol: symbol.slice(0, 20),
        isActive: true,
      },
      actorUid,
    );
    return { id: created.id, symbol: created.symbol };
  }

  private async ensureMaterialCategory(
    labelRaw: string | undefined,
    itemGroup: RegionalPriceItemGroup | undefined,
    actorUid: string,
  ): Promise<string> {
    const allCats = await materialCategoryRepository.findAll();
    const labelLower = (labelRaw ?? "").toLowerCase();
    const isService =
      itemGroup === "UPAH" ||
      itemGroup === "PEKERJAAN" ||
      labelLower.includes("upah") ||
      labelLower.includes("tenaga") ||
      labelLower.includes("jasa") ||
      labelLower.includes("pekerja");
    const isEquipment =
      !isService && (itemGroup === "ALAT" || labelLower.includes("alat"));

    const targetGroup = isService
      ? MaterialCategoryGroup.SERVICE
      : isEquipment
        ? MaterialCategoryGroup.EQUIPMENT
        : MaterialCategoryGroup.MATERIAL;

    const targetName =
      cleanText(labelRaw) ??
      (isService
        ? itemGroup === "PEKERJAAN"
          ? "Jasa & Pekerjaan (HSPK)"
          : "Upah & Tenaga Kerja"
        : isEquipment
          ? "Peralatan Konstruksi"
          : "Material Konstruksi");
    const targetLower = targetName.toLowerCase();

    const matched = allCats.find((c) => c.name.trim().toLowerCase() === targetLower);
    if (matched) {
      if (matched.group !== targetGroup) {
        await materialCategoryRepository.update(matched.id, { group: targetGroup }, actorUid);
      }
      return matched.id;
    }

    const prefix = isService ? "SVC" : isEquipment ? "EQP" : "MAT";
    let code = sanitizeCodePart(targetName, prefix, 16);
    if (allCats.some((c) => c.code.toUpperCase() === code)) {
      code = `${code.slice(0, 12)}-${allCats.length + 1}`;
    }

    const created = await materialCategoryRepository.create(
      {
        code,
        name: targetName.slice(0, 100),
        group: targetGroup,
        isActive: true,
      },
      actorUid,
    );
    return created.id;
  }

  private async ensureWorkCategory(
    nameRaw: string,
    type: WorkCategoryType,
    actorUid: string,
  ): Promise<string> {
    const allCats = await workCategoryRepository.findAll();
    const targetName = nameRaw.trim() || "Pekerjaan Konstruksi";
    const matched = allCats.find(
      (c) => c.name.trim().toLowerCase() === targetName.toLowerCase(),
    );
    if (matched) return matched.id;

    let code = sanitizeCodePart(targetName, "WRK", 16);
    if (allCats.some((c) => c.code.toUpperCase() === code)) {
      code = `${code.slice(0, 12)}-${allCats.length + 1}`;
    }

    const created = await workCategoryRepository.create(
      {
        code,
        name: targetName.slice(0, 100),
        type,
        isActive: true,
      },
      actorUid,
    );
    return created.id;
  }

  async copyMaterialsToCatalog(
    input: CopyReferenceMaterialsInput,
    actor: AdminUser,
  ): Promise<CopyReferenceMaterialsResult> {
    const existingMaterials = await materialRepository.findAll();
    const existingCodes = new Set(existingMaterials.map((m) => m.code.trim().toUpperCase()));
    const existingNames = new Set(existingMaterials.map((m) => m.name.trim().toLowerCase()));

    let createdCount = 0;
    let skippedCount = 0;
    const createdIds: string[] = [];
    const now = new Date().toISOString();

    for (const item of input.items) {
      const nameKey = item.name.trim().toLowerCase();
      const rawCode = item.code?.trim().toUpperCase();
      if (existingNames.has(nameKey) || (rawCode && existingCodes.has(rawCode))) {
        skippedCount += 1;
        continue;
      }

      const categoryId = await this.ensureMaterialCategory(
        item.categoryLabel,
        item.itemGroup,
        actor.uid,
      );
      const unit = await this.ensureUnit(item.unitSymbol, actor.uid);

      let finalCode =
        rawCode ||
        `REF-${sanitizeCodePart(item.name, "ITEM", 12)}-${existingMaterials.length + createdCount + 1}`;
      let suffix = 1;
      while (existingCodes.has(finalCode)) {
        finalCode = `${finalCode.slice(0, 18)}-${suffix}`;
        suffix += 1;
      }

      const brand = cleanText(item.brand);
      const specification = cleanText(item.specification);
      const supplier = cleanText(item.supplier);
      const vendorContact = cleanText(item.vendorContact);

      const created = await materialRepository.create(
        {
          code: finalCode,
          name: item.name.trim(),
          categoryId,
          unitId: unit.id,
          unitPrice: item.unitPrice,
          priceSource: item.isVendorQuote ? PriceSource.VENDOR_QUOTE : PriceSource.SURVEY,
          ...(brand ? { brand } : {}),
          ...(specification ? { specification } : {}),
          ...(supplier ? { supplier } : {}),
          ...(vendorContact ? { vendorContact } : {}),
          notes:
            cleanText(item.sourceReference) ??
            "Disalin dari Referensi Harga Acuan Jabodetabek",
          isActive: true,
          priceUpdatedAt: now,
          priceHistory: [
            {
              previousPrice: 0,
              newPrice: item.unitPrice,
              changedAt: now,
              changedBy: actor.email,
              reason: cleanText(item.sourceReference) ?? "Disalin dari Referensi Harga Acuan",
            },
          ],
        },
        actor.uid,
      );

      existingCodes.add(finalCode);
      existingNames.add(nameKey);
      createdIds.push(created.id);
      createdCount += 1;
    }

    if (createdCount > 0) {
      await activityLogService.record({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action: "PRICE_REF_COPIED_TO_CATALOG",
        entityType: "materials",
        entityId: createdIds[0] ?? "batch",
        summary: `Menyalin ${createdCount} item referensi harga acuan ke Katalog Barang`,
      });
    }

    return { createdCount, skippedCount, createdIds };
  }

  async copyBangunJakartaHspToAhsp(
    hspId: number,
    actor: AdminUser,
  ): Promise<CopyBangunJakartaHspResult> {
    const ahspCode = `AHSP-BJ-${hspId}`;
    const existingAhspList = await ahspRepository.findAll();
    const existingAhsp = existingAhspList.find(
      (a) => a.code.trim().toUpperCase() === ahspCode,
    );
    if (existingAhsp) {
      return {
        ahspId: existingAhsp.id,
        ahspCode: existingAhsp.code,
        workItemId: existingAhsp.workItemId,
        componentsImported: 0,
        materialsCreated: 0,
        laborItemsCreated: 0,
        alreadyExisted: true,
      };
    }

    const detail = await this.getBangunJakartaHspDetail(hspId);
    if (detail.components.length === 0) {
      throw new AppError(
        "Item HSP ini tidak memiliki rincian komponen tenaga/bahan yang valid untuk disalin ke AHSP",
        400,
        "EMPTY_HSP_COMPONENTS",
      );
    }

    const [workCategoryId, laborCategoryId, existingWorkItems, existingMaterials] =
      await Promise.all([
        this.ensureWorkCategory(detail.categoryName, WorkCategoryType.CONSTRUCTION, actor.uid),
        this.ensureWorkCategory("Tenaga Kerja Konstruksi", WorkCategoryType.LABOR, actor.uid),
        workItemRepository.findAll(),
        materialRepository.findAll(),
      ]);

    const workItemByName = new Map(
      existingWorkItems.map((w) => [w.name.trim().toLowerCase(), w]),
    );
    const workItemCodes = new Set(existingWorkItems.map((w) => w.code.trim().toUpperCase()));
    const materialByName = new Map(
      existingMaterials.map((m) => [m.name.trim().toLowerCase(), m]),
    );
    const materialCodes = new Set(existingMaterials.map((m) => m.code.trim().toUpperCase()));

    const targetUnit = await this.ensureUnit(detail.unit, actor.uid);
    let targetWorkItem = workItemByName.get(detail.name.trim().toLowerCase());
    if (!targetWorkItem) {
      let workCode = `WRK-BJ-${hspId}`;
      let seq = 1;
      while (workItemCodes.has(workCode)) {
        workCode = `WRK-BJ-${hspId}-${seq}`;
        seq += 1;
      }
      targetWorkItem = await workItemRepository.create(
        {
          code: workCode,
          name: detail.name.slice(0, 180),
          categoryId: workCategoryId,
          unitId: targetUnit.id,
          basePrice: Math.round(detail.directTotal),
          description: `Acuan Bangun Jakarta (${detail.reference})`,
          isActive: true,
        },
        actor.uid,
      );
      workItemByName.set(targetWorkItem.name.trim().toLowerCase(), targetWorkItem);
      workItemCodes.add(workCode);
    }

    let laborItemsCreated = 0;
    let materialsCreated = 0;
    const ahspComponents: Array<{
      componentType: AhspComponentType;
      referenceId: string;
      coefficient: number;
    }> = [];
    const now = new Date().toISOString();

    for (const comp of detail.components) {
      const compUnit = await this.ensureUnit(comp.unit, actor.uid);
      const compNameKey = comp.name.trim().toLowerCase();

      if (comp.categoryType === "LABOR") {
        let laborWork = workItemByName.get(compNameKey);
        if (!laborWork) {
          let laborCode = comp.code
            ? `UPH-${sanitizeCodePart(comp.code, String(comp.id), 14)}`
            : `UPH-BJ-${comp.id}`;
          let seq = 1;
          while (workItemCodes.has(laborCode)) {
            laborCode = `${laborCode.slice(0, 18)}-${seq}`;
            seq += 1;
          }
          laborWork = await workItemRepository.create(
            {
              code: laborCode,
              name: comp.name.slice(0, 160),
              categoryId: laborCategoryId,
              unitId: compUnit.id,
              basePrice: comp.unitPrice,
              description: `Upah acuan Bangun Jakarta (${detail.reference})`,
              isActive: true,
            },
            actor.uid,
          );
          workItemByName.set(compNameKey, laborWork);
          workItemCodes.add(laborCode);
          laborItemsCreated += 1;
        } else if (laborWork.basePrice === undefined) {
          const updatedLabor = await workItemRepository.update(
            laborWork.id,
            { basePrice: comp.unitPrice },
            actor.uid,
          );
          if (updatedLabor) {
            laborWork = updatedLabor;
            workItemByName.set(compNameKey, updatedLabor);
          }
        }

        ahspComponents.push({
          componentType: AhspComponentType.LABOR,
          referenceId: laborWork.id,
          coefficient: comp.coefficient,
        });
      } else {
        let mat = materialByName.get(compNameKey);
        if (!mat) {
          const matCategoryId = await this.ensureMaterialCategory(
            comp.categoryType === "EQUIPMENT" ? "Peralatan Konstruksi" : "Material Konstruksi",
            comp.categoryType === "EQUIPMENT" ? "ALAT" : "MATERIAL",
            actor.uid,
          );
          let matCode = comp.code
            ? `BJ-${sanitizeCodePart(comp.code, String(comp.id), 14)}`
            : `BJ-MAT-${comp.id}`;
          let seq = 1;
          while (materialCodes.has(matCode)) {
            matCode = `${matCode.slice(0, 18)}-${seq}`;
            seq += 1;
          }
          mat = await materialRepository.create(
            {
              code: matCode,
              name: comp.name.slice(0, 180),
              categoryId: matCategoryId,
              unitId: compUnit.id,
              unitPrice: comp.unitPrice,
              priceSource: PriceSource.SURVEY,
              notes: `Komponen HSP Bangun Jakarta (${detail.reference})`,
              isActive: true,
              priceUpdatedAt: now,
              priceHistory: [
                {
                  previousPrice: 0,
                  newPrice: comp.unitPrice,
                  changedAt: now,
                  changedBy: actor.email,
                  reason: `Impor komponen HSP Bangun Jakarta #${hspId}`,
                },
              ],
            },
            actor.uid,
          );
          materialByName.set(compNameKey, mat);
          materialCodes.add(matCode);
          materialsCreated += 1;
        }

        ahspComponents.push({
          componentType:
            comp.categoryType === "EQUIPMENT"
              ? AhspComponentType.EQUIPMENT
              : AhspComponentType.MATERIAL,
          referenceId: mat.id,
          coefficient: comp.coefficient,
        });
      }
    }

    const createdAhsp = await ahspService.createAhsp(
      {
        code: ahspCode,
        workItemId: targetWorkItem.id,
        name: detail.name.slice(0, 180),
        sourceReference: `Bangun Jakarta — ${detail.reference}`,
        isActive: true,
        components: ahspComponents,
      },
      actor,
    );

    return {
      ahspId: createdAhsp.id,
      ahspCode: createdAhsp.code,
      workItemId: targetWorkItem.id,
      componentsImported: ahspComponents.length,
      materialsCreated,
      laborItemsCreated,
      alreadyExisted: false,
    };
  }

  private async getMergedRegionalPrices(): Promise<RegionalPriceEntry[]> {
    const baseline = getOfficialBodetabekBaseline();
    let customRows: RegionalPriceEntry[] = [];
    try {
      customRows = await regionalPriceRepository.findAll();
    } catch {
      customRows = [];
    }

    if (customRows.length === 0) {
      return baseline;
    }

    const seenKeys = new Set(
      customRows.map((item) => normalizeRegionalKey(item.regionName, item.code, item.name)),
    );
    const merged = [...customRows];
    for (const item of baseline) {
      const key = normalizeRegionalKey(item.regionName, item.code, item.name);
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push(item);
      }
    }
    return merged;
  }

  async listRegionalPrices(
    query: RegionalPriceListQuery,
  ): Promise<{ items: RegionalPriceEntry[]; meta: PaginationMeta }> {
    const all = await this.getMergedRegionalPrices();
    const searchLower = query.search?.toLowerCase();
    const regionLower = query.regionName?.toLowerCase();

    const filtered = all.filter((item) => {
      if (regionLower && item.regionName.trim().toLowerCase() !== regionLower) return false;
      if (query.itemGroup && item.itemGroup !== query.itemGroup) return false;
      if (query.year && item.year !== query.year) return false;
      if (searchLower) {
        const haystack = [
          item.code,
          item.name,
          item.specification,
          item.regionName,
          item.sourceDocument,
          item.unitSymbol,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }
      return true;
    });

    return paginateArray(filtered, query.page, query.limit);
  }

  async createRegionalPrice(
    input: RegionalPriceCreateInput,
    actor: AdminUser,
  ): Promise<RegionalPriceEntry> {
    const existing = await regionalPriceRepository.findAll();
    const key = normalizeRegionalKey(input.regionName, input.code, input.name);
    const duplicate = existing.find(
      (r) => normalizeRegionalKey(r.regionName, r.code, r.name) === key,
    );
    if (duplicate) {
      throw new AppError(
        `Item "${input.code}" untuk wilayah "${input.regionName}" sudah terdaftar`,
        409,
        "CONFLICT",
      );
    }

    const created = await regionalPriceRepository.create(input, actor.uid);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "REGIONAL_PRICE_CREATED",
      entityType: "regional_prices",
      entityId: created.id,
      summary: `Menambahkan harga acuan ${created.regionName}: ${created.name}`,
    });
    return created;
  }

  async updateRegionalPrice(
    id: string,
    input: RegionalPriceUpdateInput,
    actor: AdminUser,
  ): Promise<RegionalPriceEntry> {
    const existing = await regionalPriceRepository.findById(id);
    if (!existing) {
      throw new AppError("Data harga acuan wilayah tidak ditemukan", 404, "NOT_FOUND");
    }
    const updated = await regionalPriceRepository.update(id, input, actor.uid);
    if (!updated) {
      throw new AppError("Data harga acuan wilayah tidak ditemukan", 404, "NOT_FOUND");
    }
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "REGIONAL_PRICE_UPDATED",
      entityType: "regional_prices",
      entityId: updated.id,
      summary: `Memperbarui harga acuan ${updated.regionName}: ${updated.name}`,
    });
    return updated;
  }

  async deleteRegionalPrice(id: string, actor: AdminUser): Promise<void> {
    const existing = await regionalPriceRepository.findById(id);
    if (!existing) {
      throw new AppError("Data harga acuan wilayah tidak ditemukan", 404, "NOT_FOUND");
    }
    await regionalPriceRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "REGIONAL_PRICE_DELETED",
      entityType: "regional_prices",
      entityId: id,
      summary: `Menghapus harga acuan ${existing.regionName}: ${existing.name}`,
    });
  }

  async generateRegionalTemplateExcel(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RAB Management System";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Template SSH Jabodetabek");
    sheet.columns = [
      { header: "Wilayah (Kota/Kab)", key: "regionName", width: 22 },
      { header: "Kelompok (MATERIAL/UPAH/ALAT/PEKERJAAN)", key: "itemGroup", width: 22 },
      { header: "Kode Item SSH", key: "code", width: 18 },
      { header: "Uraian Barang / Pekerjaan", key: "name", width: 38 },
      { header: "Spesifikasi", key: "specification", width: 32 },
      { header: "Satuan", key: "unitSymbol", width: 12 },
      { header: "Harga Satuan (IDR)", key: "unitPrice", width: 20 },
      { header: "Tahun", key: "year", width: 10 },
      { header: "Dokumen Acuan (Perwali/Perbup/Pergub)", key: "sourceDocument", width: 34 },
      { header: "Catatan", key: "notes", width: 24 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    });

    sheet.addRows([
      {
        regionName: "Kota Depok",
        itemGroup: "MATERIAL",
        code: "SSH-DPK-001",
        name: "Semen Portland 50 Kg",
        specification: "SNI 2049, zak 50 kg",
        unitSymbol: "Sak",
        unitPrice: 74500,
        year: 2026,
        sourceDocument: "Perwali Depok No. 19 Tahun 2025",
        notes: "Contoh baris — ganti dengan data SSH resmi",
      },
      {
        regionName: "Kota Bekasi",
        itemGroup: "UPAH",
        code: "SSH-BKS-001",
        name: "Tukang Batu / Kayu",
        specification: "Upah harian kerja 8 jam",
        unitSymbol: "OH",
        unitPrice: 185000,
        year: 2026,
        sourceDocument: "Perwali Bekasi No. 28 Tahun 2025",
        notes: "Contoh baris — ganti dengan data SSH resmi",
      },
      {
        regionName: "Kab. Bogor",
        itemGroup: "MATERIAL",
        code: "SSH-BGR-001",
        name: "Pasir Beton",
        specification: "Pasir beton bersih kadar lumpur < 5%",
        unitSymbol: "M3",
        unitPrice: 365000,
        year: 2026,
        sourceDocument: "Perbup Bogor No. 17 Tahun 2025",
        notes: "Contoh baris — ganti dengan data SSH resmi",
      },
    ]);

    const guideSheet = workbook.addWorksheet("Panduan Pengisian");
    guideSheet.columns = [
      { header: "Kolom", key: "col", width: 28 },
      { header: "Keterangan", key: "desc", width: 70 },
    ];
    guideSheet.addRows([
      {
        col: "Wilayah (Kota/Kab)",
        desc: "Disarankan gunakan nama baku Jabodetabek: DKI Jakarta, Kota Depok, Kota Bogor, Kab. Bogor, Kota Bekasi, Kab. Bekasi, Kota Tangerang, Kota Tangerang Selatan, Kab. Tangerang.",
      },
      {
        col: "Kelompok",
        desc: "Isi salah satu: MATERIAL, UPAH, ALAT, atau PEKERJAAN.",
      },
      {
        col: "Harga Satuan (IDR)",
        desc: "Isi angka murni dalam Rupiah (tanpa Rp). Baris dengan Wilayah + Kode Item yang sama akan memperbarui data lama.",
      },
    ]);

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async importRegionalExcel(
    buffer: Buffer,
    actor: AdminUser,
  ): Promise<RegionalPriceImportResult> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new AppError("File Excel tidak memiliki worksheet yang valid", 400, "INVALID_EXCEL");
    }

    const existing = await regionalPriceRepository.findAll();
    const existingByKey = new Map(
      existing.map((item) => [
        normalizeRegionalKey(item.regionName, item.code, item.name),
        item,
      ]),
    );

    const db = getFirestoreDb();
    const supportsBatch = typeof (db as { batch?: unknown }).batch === "function";
    const batchOps: Array<
      | { kind: "update"; id: string; data: Record<string, unknown> }
      | { kind: "create"; id: string; data: Record<string, unknown> }
    > = [];

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: Array<{ row: number; message: string }> = [];
    const nowIso = new Date().toISOString();

    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      const regionName = getExcelCellText(row.getCell(1));
      const groupRaw = getExcelCellText(row.getCell(2));
      const code = getExcelCellText(row.getCell(3));
      const name = getExcelCellText(row.getCell(4));
      const specification = getExcelCellText(row.getCell(5));
      const unitSymbol = getExcelCellText(row.getCell(6));
      const unitPrice = parseExcelPrice(row.getCell(7));
      const yearRaw = getExcelCellText(row.getCell(8));
      const sourceDocument = getExcelCellText(row.getCell(9));
      const notes = getExcelCellText(row.getCell(10));

      if (!regionName && !code && !name) {
        continue;
      }

      if (!regionName || !name || !unitSymbol) {
        skippedCount += 1;
        errors.push({
          row: rowNumber,
          message: "Kolom Wilayah, Uraian Barang/Pekerjaan, dan Satuan wajib diisi",
        });
        continue;
      }

      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        skippedCount += 1;
        errors.push({
          row: rowNumber,
          message: "Harga Satuan harus berupa angka lebih besar dari 0",
        });
        continue;
      }

      const itemGroup = parseItemGroup(groupRaw || "MATERIAL");
      const finalCode =
        code || `SSH-${sanitizeCodePart(regionName, "REG", 6)}-${rowNumber}`;
      const parsedYear = Number(yearRaw);
      const year =
        Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2100
          ? parsedYear
          : 2026;
      const finalSource = sourceDocument || `SSH ${regionName} ${year}`;

      const key = normalizeRegionalKey(regionName, finalCode, name);
      const matched = existingByKey.get(key);

      if (matched) {
        const updateData = {
          regionName,
          itemGroup,
          code: finalCode,
          name,
          ...(specification ? { specification } : {}),
          unitSymbol,
          unitPrice,
          year,
          sourceDocument: finalSource,
          ...(notes ? { notes } : {}),
          updatedAt: nowIso,
          updatedBy: actor.uid,
        };
        if (supportsBatch) {
          batchOps.push({ kind: "update", id: matched.id, data: updateData });
        } else {
          await regionalPriceRepository.update(matched.id, updateData, actor.uid);
        }
        updatedCount += 1;
      } else {
        const docRef = supportsBatch
          ? db.collection(FIRESTORE_COLLECTIONS.REGIONAL_PRICES).doc()
          : null;
        const payload: Omit<RegionalPriceEntry, "id" | "createdAt" | "updatedAt" | "createdBy" | "updatedBy"> = {
          regionName,
          itemGroup,
          code: finalCode,
          name,
          ...(specification ? { specification } : {}),
          unitSymbol,
          unitPrice,
          year,
          sourceDocument: finalSource,
          ...(notes ? { notes } : {}),
        };
        if (supportsBatch && docRef) {
          const fullDoc = {
            id: docRef.id,
            ...payload,
            createdAt: nowIso,
            updatedAt: nowIso,
            createdBy: actor.uid,
            updatedBy: actor.uid,
          };
          batchOps.push({ kind: "create", id: docRef.id, data: fullDoc });
          existingByKey.set(key, fullDoc as RegionalPriceEntry);
        } else {
          const created = await regionalPriceRepository.create(payload, actor.uid);
          existingByKey.set(key, created);
        }
        createdCount += 1;
      }
    }

    if (supportsBatch && batchOps.length > 0) {
      const colRef = db.collection(FIRESTORE_COLLECTIONS.REGIONAL_PRICES);
      for (let i = 0; i < batchOps.length; i += 400) {
        const chunk = batchOps.slice(i, i + 400);
        const batch = db.batch();
        for (const op of chunk) {
          const docRef = colRef.doc(op.id);
          if (op.kind === "update") {
            batch.update(docRef, op.data);
          } else {
            batch.set(docRef, op.data);
          }
        }
        await batch.commit();
      }
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "REGIONAL_PRICE_IMPORTED",
      entityType: "regional_prices",
      entityId: "excel-import",
      summary: `Import Excel SSH/HSPK Jabodetabek: ${createdCount} baru, ${updatedCount} diperbarui`,
    });

    return { createdCount, updatedCount, skippedCount, errors };
  }
}

export const priceReferencesService = new PriceReferencesService();
