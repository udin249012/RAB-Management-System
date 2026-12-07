import ExcelJS from "exceljs";
import type {
  AdminUser,
  IkkBpsSyncResult,
  IkkImportResult,
  IkkRegion,
  IkkSyncStatus,
} from "@rab/shared-types";
import type {
  IkkBpsConfigInput,
  IkkBpsSyncInput,
  IkkRegionCreateInput,
  IkkRegionUpdateInput,
} from "@rab/shared-validation";
import { ikkRegionCreateSchema } from "@rab/shared-validation";
import { FIRESTORE_COLLECTIONS } from "../../config/collections.js";
import { loadEnvironment } from "../../config/environment.js";
import { getFirestoreDb } from "../../config/firebase.js";
import { activityLogService } from "../../services/activityLog.service.js";
import { AppError } from "../../utils/AppError.js";
import { BPS_PROVINCE_PREFIX_MAP, IKK_VERIFIED_STARTER_REGIONS } from "./ikk.defaults.js";
import { ikkRepository } from "./ikk.repository.js";

const DAILY_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;
const BPS_FETCH_TIMEOUT_MS = 12000;

interface IkkSyncMetaDoc {
  savedApiKey?: string;
  autoSyncEnabled?: boolean;
  domain?: string;
  varId?: number;
  varLabel?: string;
  referenceCity?: string;
  referenceYear?: number;
  lastSyncedAt?: string;
  lastSyncSummary?: string;
  lastSyncError?: string;
  updatedAt?: string;
  updatedBy?: string;
}

function normalizeRegionKey(provinceName: string, regionName: string): string {
  return `${provinceName.trim().toLowerCase()}::${regionName.trim().toLowerCase()}`;
}

function maskApiKey(key?: string): string | undefined {
  if (!key) return undefined;
  const trimmed = key.trim();
  if (!trimmed) return undefined;
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}

function getExcelCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    return String(val).trim();
  }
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

function parseExcelDecimal(cell: ExcelJS.Cell): number {
  if (typeof cell.value === "number") return cell.value;
  if (
    cell.value &&
    typeof cell.value === "object" &&
    "result" in cell.value &&
    typeof cell.value.result === "number"
  ) {
    return cell.value.result;
  }
  const raw = getExcelCellText(cell).replace(/\s+/g, "").replace(/,/g, ".");
  if (!raw) return Number.NaN;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export class IkkService {
  private inFlightDailySync: Promise<void> | null = null;

  private async getSyncMeta(): Promise<IkkSyncMetaDoc> {
    try {
      const doc = await getFirestoreDb()
        .collection(FIRESTORE_COLLECTIONS.COMPANY_SETTINGS)
        .doc("ikk_sync_meta")
        .get();
      if (!doc.exists) return {};
      return (doc.data() ?? {}) as IkkSyncMetaDoc;
    } catch {
      return {};
    }
  }

  private async saveSyncMeta(patch: Partial<IkkSyncMetaDoc>): Promise<void> {
    try {
      const docRef = getFirestoreDb()
        .collection(FIRESTORE_COLLECTIONS.COMPANY_SETTINGS)
        .doc("ikk_sync_meta");
      const current = await this.getSyncMeta();
      await docRef.set({
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Ignore if test store does not initialize company_settings
    }
  }

  private resolveEffectiveApiKey(
    overrideKey: string | undefined,
    meta: IkkSyncMetaDoc,
  ): { apiKey?: string; source: IkkSyncStatus["apiKeySource"] } {
    const envKey = loadEnvironment().BPS_WEB_API_KEY?.trim();
    if (overrideKey?.trim()) {
      return { apiKey: overrideKey.trim(), source: "SAVED" };
    }
    if (meta.savedApiKey?.trim()) {
      return { apiKey: meta.savedApiKey.trim(), source: "SAVED" };
    }
    if (envKey) {
      return { apiKey: envKey, source: "ENV" };
    }
    return { apiKey: undefined, source: "NONE" };
  }

  private async fetchBpsJson<T>(params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams(params);
    const url = `https://webapi.bps.go.id/v1/api/list?${query.toString()}`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "RAB-Management-System/1.0",
      },
      signal: AbortSignal.timeout(BPS_FETCH_TIMEOUT_MS),
    });

    const rawText = await response.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    const bpsMessage = typeof parsed?.message === "string" ? parsed.message : undefined;
    const isInvalidKey =
      response.status === 401 ||
      parsed?.code === "KEY_MISSING" ||
      (bpsMessage ? bpsMessage.toLowerCase().includes("invalid api key") : false);

    if (isInvalidKey) {
      throw new AppError(
        "API Key ditolak oleh WebAPI BPS (Invalid API KEY). Pastikan Anda menyalin kolom API Key (bukan Private Key) dari profil developer webapi.bps.go.id.",
        401,
        "BPS_INVALID_API_KEY",
      );
    }

    if (!response.ok || parsed?.status === "Error") {
      const detail = bpsMessage ? `: ${bpsMessage}` : "";
      throw new AppError(
        `Gagal menghubungi WebAPI BPS (HTTP ${response.status}${detail}). Periksa API Key, Domain, dan ID Variabel BPS Anda.`,
        502,
        "BPS_UPSTREAM_ERROR",
      );
    }

    if (!parsed) {
      throw new AppError(
        "Respons WebAPI BPS tidak berformat JSON yang valid.",
        502,
        "BPS_INVALID_PAYLOAD",
      );
    }

    return parsed as T;
  }

  private async discoverIkkVariable(
    apiKey: string,
    domain: string,
  ): Promise<{ varId: number; label: string }> {
    const keywords = ["Kemahalan", "IKK", "Konstruksi"];

    for (const kw of keywords) {
      const json = await this.fetchBpsJson<{
        status?: string;
        data?: unknown[];
      }>({
        model: "var",
        lang: "ind",
        domain,
        keyword: kw,
        key: apiKey,
      });

      const dataArr = Array.isArray(json.data) ? json.data : [];
      const rowArrays = dataArr.filter((entry): entry is Array<Record<string, unknown>> =>
        Array.isArray(entry),
      );
      const rows = rowArrays[rowArrays.length - 1] ?? [];

      const candidates = rows
        .map((item) => ({
          varId: Number(item.var_id ?? item.val),
          title: String(item.title ?? item.label ?? "")
            .replace(/<[^>]+>/g, "")
            .trim(),
        }))
        .filter((item) => Number.isInteger(item.varId) && item.varId > 0 && item.title.length > 0);

      if (candidates.length === 0) continue;

      const best =
        candidates.find(
          (c) =>
            c.title.toLowerCase().includes("indeks kemahalan konstruksi") &&
            c.title.toLowerCase().includes("kabupaten/kota"),
        ) ??
        candidates.find((c) => c.title.toLowerCase().includes("indeks kemahalan konstruksi")) ??
        candidates.find((c) => c.title.toLowerCase().includes("ikk")) ??
        candidates[0]!;

      return { varId: best.varId, label: best.title };
    }

    throw new AppError(
      "ID Variabel IKK tidak ditemukan otomatis dari WebAPI BPS. Masukkan ID Variabel IKK secara manual.",
      404,
      "BPS_VARIABLE_NOT_FOUND",
    );
  }

  private async resolveBpsPeriodTh(
    apiKey: string,
    domain: string,
    varId: number,
    requestedYear?: number,
  ): Promise<number> {
    try {
      const json = await this.fetchBpsJson<{ data?: unknown[] }>({
        model: "th",
        lang: "ind",
        domain,
        var: String(varId),
        key: apiKey,
      });
      const dataArr = Array.isArray(json.data) ? json.data : [];
      const rowArrays = dataArr.filter((entry): entry is Array<Record<string, unknown>> =>
        Array.isArray(entry),
      );
      const rows = rowArrays[rowArrays.length - 1] ?? [];
      const periods = rows
        .map((r) => ({
          thId: Number(r.th_id ?? r.val),
          yearNum: Number(String(r.th ?? r.label ?? "").replace(/\D+/g, "")),
        }))
        .filter((p) => Number.isInteger(p.thId) && p.thId > 0);

      if (periods.length > 0) {
        if (requestedYear) {
          const exact = periods.find((p) => p.yearNum === requestedYear);
          if (exact) return exact.thId;
        }
        periods.sort((a, b) => b.yearNum - a.yearNum || b.thId - a.thId);
        return periods[0]!.thId;
      }
    } catch (err) {
      if (err instanceof AppError && err.code === "BPS_INVALID_API_KEY") {
        throw err;
      }
    }
    const fallbackYear = requestedYear ?? new Date().getFullYear();
    return Math.max(120, fallbackYear - 1900);
  }

  async ensureStarterRegions(actorUid = "system-ikk-seed"): Promise<void> {
    const existing = await ikkRepository.findAll();
    if (existing.length > 0) return;

    for (const seed of IKK_VERIFIED_STARTER_REGIONS) {
      await ikkRepository.create(
        {
          provinceName: seed.provinceName,
          regionName: seed.regionName,
          ikkScore: seed.ikkScore,
          referenceCity: seed.referenceCity,
          referenceYear: seed.referenceYear,
          source: seed.source,
        },
        actorUid,
        seed.id,
      );
    }
  }

  private async maybeRunDailyAutoSync(): Promise<void> {
    const meta = await this.getSyncMeta();
    const { apiKey } = this.resolveEffectiveApiKey(undefined, meta);
    if (!meta.autoSyncEnabled || !apiKey) return;

    const lastTime = meta.lastSyncedAt ? Date.parse(meta.lastSyncedAt) : 0;
    if (Number.isFinite(lastTime) && lastTime > 0 && Date.now() - lastTime < DAILY_SYNC_INTERVAL_MS) {
      return;
    }

    if (!this.inFlightDailySync) {
      this.inFlightDailySync = (async () => {
        try {
          await this.syncFromBpsWebApi(
            {
              apiKey,
              domain: meta.domain || "0000",
              varId: meta.varId,
              referenceCity: meta.referenceCity || "Kota Surabaya",
              autoSyncEnabled: true,
              saveConfig: false,
            },
            { uid: "system-daily-sync", email: "system@rabsys" } as AdminUser,
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : "Gagal sinkronisasi harian BPS";
          await this.saveSyncMeta({ lastSyncError: message });
        } finally {
          this.inFlightDailySync = null;
        }
      })();
    }

    await this.inFlightDailySync;
  }

  async listRegions(): Promise<IkkRegion[]> {
    await this.ensureStarterRegions();
    await this.maybeRunDailyAutoSync();
    return ikkRepository.findAll();
  }

  async getSyncStatus(): Promise<IkkSyncStatus> {
    const meta = await this.getSyncMeta();
    const { apiKey, source } = this.resolveEffectiveApiKey(undefined, meta);
    const nextSyncAt =
      meta.autoSyncEnabled && meta.lastSyncedAt
        ? new Date(Date.parse(meta.lastSyncedAt) + DAILY_SYNC_INTERVAL_MS).toISOString()
        : undefined;

    return {
      hasApiKey: Boolean(apiKey),
      apiKeySource: source,
      maskedApiKey: maskApiKey(apiKey),
      autoSyncEnabled: Boolean(meta.autoSyncEnabled),
      syncIntervalHours: 24,
      domain: meta.domain || "0000",
      varId: meta.varId,
      varLabel: meta.varLabel,
      referenceYear: meta.referenceYear,
      lastSyncedAt: meta.lastSyncedAt,
      nextSyncAt,
      lastSyncSummary: meta.lastSyncSummary,
      lastSyncError: meta.lastSyncError,
    };
  }

  async updateSyncConfig(input: IkkBpsConfigInput, actor: AdminUser): Promise<IkkSyncStatus> {
    const meta = await this.getSyncMeta();
    const nextPatch: Partial<IkkSyncMetaDoc> = {
      autoSyncEnabled: input.autoSyncEnabled,
      domain: input.domain,
      referenceCity: input.referenceCity,
      updatedBy: actor.uid,
    };
    if (input.varId !== undefined) {
      nextPatch.varId = input.varId;
    }
    if (input.clearSavedKey) {
      nextPatch.savedApiKey = "";
    } else if (input.apiKey?.trim()) {
      nextPatch.savedApiKey = input.apiKey.trim();
    } else if (meta.savedApiKey) {
      nextPatch.savedApiKey = meta.savedApiKey;
    }

    await this.saveSyncMeta(nextPatch);
    return this.getSyncStatus();
  }

  async createRegion(input: IkkRegionCreateInput, actor: AdminUser): Promise<IkkRegion> {
    const existing = await ikkRepository.findAll();
    const targetKey = normalizeRegionKey(input.provinceName, input.regionName);
    const duplicate = existing.find(
      (item) => normalizeRegionKey(item.provinceName, item.regionName) === targetKey,
    );
    if (duplicate) {
      throw new AppError(
        `Data IKK untuk "${input.regionName}" (${input.provinceName}) sudah terdaftar`,
        409,
        "CONFLICT",
      );
    }

    const created = await ikkRepository.create(
      {
        ...input,
        source: "MANUAL_IMPORT",
      },
      actor.uid,
    );

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "IKK_REGION_CREATED",
      entityType: "ikk_regions",
      entityId: created.id,
      summary: `Menambahkan indeks IKK ${created.regionName} (${created.provinceName}): ${created.ikkScore}`,
    });

    return created;
  }

  async updateRegion(
    id: string,
    input: IkkRegionUpdateInput,
    actor: AdminUser,
  ): Promise<IkkRegion> {
    const current = await ikkRepository.findById(id);
    if (!current) {
      throw new AppError("Data wilayah IKK tidak ditemukan", 404, "NOT_FOUND");
    }

    const updated = await ikkRepository.update(
      id,
      {
        ...input,
        source: "MANUAL_IMPORT",
      },
      actor.uid,
    );
    if (!updated) {
      throw new AppError("Data wilayah IKK tidak ditemukan", 404, "NOT_FOUND");
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "IKK_REGION_UPDATED",
      entityType: "ikk_regions",
      entityId: updated.id,
      summary: `Memperbarui indeks IKK ${updated.regionName}: ${updated.ikkScore}`,
    });

    return updated;
  }

  async deleteRegion(id: string, actor: AdminUser): Promise<void> {
    const current = await ikkRepository.findById(id);
    if (!current) {
      throw new AppError("Data wilayah IKK tidak ditemukan", 404, "NOT_FOUND");
    }

    await ikkRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "IKK_REGION_DELETED",
      entityType: "ikk_regions",
      entityId: id,
      summary: `Menghapus wilayah IKK ${current.regionName} (${current.provinceName})`,
    });
  }

  async generateTemplateExcel(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RAB Management System";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Template IKK Daerah", {
      views: [{ state: "frozen", ySplit: 1, showGridLines: true }],
    });
    sheet.columns = [
      { header: "Provinsi", key: "provinceName", width: 26 },
      { header: "Kabupaten / Kota", key: "regionName", width: 34 },
      { header: "Skor IKK", key: "ikkScore", width: 16 },
      { header: "Kota Acuan", key: "referenceCity", width: 22 },
      { header: "Tahun Rilis", key: "referenceYear", width: 14 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });

    const sampleRows = [
      ["DKI Jakarta", "Kota Jakarta Pusat", 130.65, "Kota Surabaya", 2025],
      ["Jawa Barat", "Kota Bandung", 130.26, "Kota Surabaya", 2025],
      ["Jawa Timur", "Kota Surabaya (Acuan Nasional)", 100.0, "Kota Surabaya", 2025],
    ];
    for (const rowVals of sampleRows) {
      const r = sheet.addRow(rowVals);
      r.getCell(3).numFmt = "0.00";
    }

    const guideSheet = workbook.addWorksheet("Panduan Import IKK");
    guideSheet.columns = [{ header: "Panduan Import Data IKK BPS", width: 78 }];
    guideSheet.getRow(1).font = { bold: true, color: { argb: "FF0F2B5C" } };
    guideSheet.addRow([
      "1. Isi kolom Provinsi, Kabupaten / Kota, dan Skor IKK sesuai tabel publikasi resmi BPS.",
    ]);
    guideSheet.addRow(["2. Skor IKK mendukung pemisah titik (130.65) maupun koma (130,65)."]);
    guideSheet.addRow([
      "3. Jika nama Provinsi + Kabupaten/Kota sudah ada di sistem, skor akan diperbarui otomatis.",
    ]);
    guideSheet.addRow(["4. Simpan berkas sebagai .xlsx sebelum diunggah ke sistem."]);

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  async importExcel(buffer: Buffer, actor: AdminUser): Promise<IkkImportResult> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new AppError("File Excel IKK tidak memiliki worksheet", 400, "INVALID_EXCEL");
    }

    const existing = await ikkRepository.findAll();
    const existingByKey = new Map(
      existing.map((item) => [normalizeRegionKey(item.provinceName, item.regionName), item]),
    );

    const result: IkkImportResult = {
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errors: [],
    };

    for (let rowIndex = 2; rowIndex <= sheet.rowCount; rowIndex += 1) {
      const row = sheet.getRow(rowIndex);
      const provinceName = getExcelCellText(row.getCell(1));
      const regionName = getExcelCellText(row.getCell(2));
      const ikkScore = parseExcelDecimal(row.getCell(3));
      const referenceCity = getExcelCellText(row.getCell(4)) || "Kota Surabaya";
      const referenceYearRaw = getExcelCellText(row.getCell(5));
      const referenceYear = referenceYearRaw ? Number(referenceYearRaw) : 2025;

      if (!provinceName && !regionName) {
        continue;
      }

      const parsed = ikkRegionCreateSchema.safeParse({
        provinceName,
        regionName,
        ikkScore,
        referenceCity,
        referenceYear,
      });

      if (!parsed.success) {
        result.skippedCount += 1;
        result.errors.push({
          row: rowIndex,
          message: parsed.error.issues.map((i) => i.message).join(", "),
        });
        continue;
      }

      const key = normalizeRegionKey(parsed.data.provinceName, parsed.data.regionName);
      const matched = existingByKey.get(key);
      if (matched) {
        const updated = await ikkRepository.update(
          matched.id,
          { ...parsed.data, source: "MANUAL_IMPORT" },
          actor.uid,
        );
        if (updated) existingByKey.set(key, updated);
        result.updatedCount += 1;
      } else {
        const created = await ikkRepository.create(
          { ...parsed.data, source: "MANUAL_IMPORT" },
          actor.uid,
        );
        existingByKey.set(key, created);
        result.createdCount += 1;
      }
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "IKK_REGIONS_IMPORTED",
      entityType: "ikk_regions",
      entityId: "bulk",
      summary: `Import Excel IKK: ${result.createdCount} baru, ${result.updatedCount} diperbarui, ${result.skippedCount} dilewati`,
    });

    return result;
  }

  /**
   * Sinkronisasi langsung dengan WebAPI resmi BPS (webapi.bps.go.id).
   * Mendukung deteksi otomatis ID Variabel IKK serta penyimpanan konfigurasi auto-sync harian.
   */
  async syncFromBpsWebApi(input: IkkBpsSyncInput, actor: AdminUser): Promise<IkkBpsSyncResult> {
    const meta = await this.getSyncMeta();
    const { apiKey } = this.resolveEffectiveApiKey(input.apiKey, meta);
    if (!apiKey) {
      throw new AppError(
        "API Key WebAPI BPS belum dikonfigurasi. Daftar gratis di https://webapi.bps.go.id lalu masukkan API Key atau set variabel BPS_WEB_API_KEY.",
        400,
        "BPS_API_KEY_REQUIRED",
      );
    }

    const domain = input.domain || meta.domain || "0000";
    let varId = input.varId ?? meta.varId;
    let varLabel = meta.varLabel;

    if (!varId) {
      const discovered = await this.discoverIkkVariable(apiKey, domain);
      varId = discovered.varId;
      varLabel = discovered.label;
    }

    const periodTh = await this.resolveBpsPeriodTh(apiKey, domain, varId, input.year);

    const safeParams = new URLSearchParams({
      model: "data",
      lang: "ind",
      domain,
      var: String(varId),
      th: String(periodTh),
      key: "***",
    });
    const maskedUrl = `https://webapi.bps.go.id/v1/api/list?${safeParams.toString()}`;

    const payload = await this.fetchBpsJson<{
      status?: string;
      var?: Array<{ val?: number; label?: string }>;
      vervar?: Array<{ val: number; label: string }>;
      tahun?: Array<{ val: number; label: string }>;
      turvar?: Array<{ val: number; label: string }>;
      datacontent?: Record<string, number>;
    }>({
      model: "data",
      lang: "ind",
      domain,
      var: String(varId),
      th: String(periodTh),
      key: apiKey,
    });

    if (payload.status !== "OK" || !Array.isArray(payload.vervar) || !payload.datacontent) {
      throw new AppError(
        "Respons WebAPI BPS tidak memuat dataset tabel dinamis IKK yang valid.",
        502,
        "BPS_INVALID_PAYLOAD",
      );
    }

    if (!varLabel && Array.isArray(payload.var) && payload.var[0]?.label) {
      varLabel = payload.var[0].label.replace(/<[^>]+>/g, "").trim();
    }

    const years = Array.isArray(payload.tahun) ? payload.tahun : [];
    const targetYearObj = input.year
      ? years.find((y) => Number(y.label) === input.year) ?? years[years.length - 1]
      : years[years.length - 1];
    const targetYear = targetYearObj ? Number(targetYearObj.label) || 2025 : input.year ?? 2025;
    const turvarCode = payload.turvar?.[0]?.val ?? 0;

    const existing = await ikkRepository.findAll();
    const existingByRegion = new Map(
      existing.map((r) => [r.regionName.trim().toLowerCase(), r]),
    );

    const db = getFirestoreDb();
    const supportsBatch = typeof (db as { batch?: unknown }).batch === "function";
    const batchOps: Array<
      | { kind: "update"; id: string; data: Record<string, unknown> }
      | { kind: "create"; id: string; data: Record<string, unknown> }
    > = [];
    const nowIso = new Date().toISOString();

    let updatedCount = 0;
    let createdCount = 0;

    for (const regionItem of payload.vervar) {
      const rawLabel = regionItem.label.replace(/<[^>]+>/g, "").trim();
      if (!rawLabel || rawLabel.toLowerCase() === "indonesia") continue;

      const keyCandidates = targetYearObj
        ? [
            `${regionItem.val}${varId}${turvarCode}${targetYearObj.val}0`,
            `${regionItem.val}${varId}${turvarCode}${targetYearObj.val}`,
          ]
        : [];
      const fallbackKey = Object.keys(payload.datacontent).find((k) =>
        k.startsWith(`${regionItem.val}${varId}`),
      );

      let score: number | undefined;
      for (const candidate of keyCandidates) {
        if (typeof payload.datacontent[candidate] === "number") {
          score = payload.datacontent[candidate];
          break;
        }
      }
      if (
        score === undefined &&
        fallbackKey &&
        typeof payload.datacontent[fallbackKey] === "number"
      ) {
        score = payload.datacontent[fallbackKey];
      }

      if (score === undefined || !Number.isFinite(score) || score <= 0) {
        continue;
      }

      const regionCodeStr = String(regionItem.val);
      const provPrefix = regionCodeStr.slice(0, 2);
      const resolvedProvince = BPS_PROVINCE_PREFIX_MAP[provPrefix] ?? rawLabel;
      const isProvinceRow = regionCodeStr.endsWith("00");
      const displayRegionName = isProvinceRow
        ? `Rata-Rata Provinsi ${resolvedProvince}`
        : rawLabel;

      const rawLower = rawLabel.toLowerCase();
      const matched =
        existingByRegion.get(displayRegionName.toLowerCase()) ??
        existingByRegion.get(rawLower) ??
        existingByRegion.get(`kab. ${rawLower}`) ??
        existingByRegion.get(`rata-rata provinsi ${rawLower}`) ??
        (rawLower === "kota surabaya"
          ? existingByRegion.get("kota surabaya (acuan nasional)")
          : undefined);

      const cleanScore = Number(score.toFixed(2));
      if (matched) {
        const updatePayload = {
          provinceName: resolvedProvince,
          ikkScore: cleanScore,
          referenceCity: input.referenceCity,
          referenceYear: targetYear,
          source: "BPS_WEBAPI" as const,
          updatedAt: nowIso,
          updatedBy: actor.uid,
        };
        if (supportsBatch) {
          batchOps.push({ kind: "update", id: matched.id, data: updatePayload });
        } else {
          await ikkRepository.update(matched.id, updatePayload, actor.uid);
        }
        updatedCount += 1;
      } else {
        const docId = `ikk-bps-${regionCodeStr}`;
        const createPayload = {
          id: docId,
          provinceName: resolvedProvince,
          regionName: displayRegionName,
          ikkScore: cleanScore,
          referenceCity: input.referenceCity,
          referenceYear: targetYear,
          source: "BPS_WEBAPI",
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: actor.uid,
          updatedBy: actor.uid,
        };
        if (supportsBatch) {
          batchOps.push({ kind: "create", id: docId, data: createPayload });
        } else {
          await ikkRepository.create(
            {
              provinceName: resolvedProvince,
              regionName: displayRegionName,
              ikkScore: cleanScore,
              referenceCity: input.referenceCity,
              referenceYear: targetYear,
              source: "BPS_WEBAPI",
            },
            actor.uid,
            docId,
          );
        }
        createdCount += 1;
      }
    }

    if (supportsBatch && batchOps.length > 0) {
      const colRef = db.collection(FIRESTORE_COLLECTIONS.IKK_REGIONS);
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
    const summaryText = `${createdCount} baru, ${updatedCount} diperbarui (tahun ${targetYear})`;
    await this.saveSyncMeta({
      ...(input.saveConfig !== false && input.apiKey?.trim()
        ? { savedApiKey: input.apiKey.trim() }
        : {}),
      autoSyncEnabled:
        input.autoSyncEnabled !== undefined
          ? input.autoSyncEnabled
          : Boolean(meta.autoSyncEnabled || input.saveConfig),
      domain,
      varId,
      varLabel,
      referenceCity: input.referenceCity,
      referenceYear: targetYear,
      lastSyncedAt: nowIso,
      lastSyncSummary: summaryText,
      lastSyncError: "",
      updatedBy: actor.uid,
    });

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "IKK_BPS_SYNCED",
      entityType: "ikk_regions",
      entityId: "bps-webapi",
      summary: `Sinkronisasi WebAPI BPS (var ${varId}): ${summaryText}`,
    });

    return {
      syncedCount: createdCount + updatedCount,
      createdCount,
      updatedCount,
      referenceYear: targetYear,
      varId,
      varLabel,
      endpointUrl: maskedUrl,
    };
  }
}

export const ikkService = new IkkService();
