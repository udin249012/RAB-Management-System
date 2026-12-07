import ExcelJS from "exceljs";
import type {
  AdminUser,
  IkkBpsSyncResult,
  IkkImportResult,
  IkkRegion,
} from "@rab/shared-types";
import type {
  IkkBpsSyncInput,
  IkkRegionCreateInput,
  IkkRegionUpdateInput,
} from "@rab/shared-validation";
import { ikkRegionCreateSchema } from "@rab/shared-validation";
import { loadEnvironment } from "../../config/environment.js";
import { activityLogService } from "../../services/activityLog.service.js";
import { AppError } from "../../utils/AppError.js";
import { IKK_VERIFIED_STARTER_REGIONS } from "./ikk.defaults.js";
import { ikkRepository } from "./ikk.repository.js";

function normalizeRegionKey(provinceName: string, regionName: string): string {
  return `${provinceName.trim().toLowerCase()}::${regionName.trim().toLowerCase()}`;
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

  async listRegions(): Promise<IkkRegion[]> {
    await this.ensureStarterRegions();
    return ikkRepository.findAll();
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
    guideSheet.addRow(["1. Isi kolom Provinsi, Kabupaten / Kota, dan Skor IKK sesuai tabel publikasi resmi BPS."]);
    guideSheet.addRow(["2. Skor IKK mendukung pemisah titik (130.65) maupun koma (130,65)."]);
    guideSheet.addRow(["3. Jika nama Provinsi + Kabupaten/Kota sudah ada di sistem, skor akan diperbarui otomatis."]);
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
   * Membutuhkan API Key BPS yang valid pada env BPS_WEB_API_KEY atau input user.
   */
  async syncFromBpsWebApi(input: IkkBpsSyncInput, actor: AdminUser): Promise<IkkBpsSyncResult> {
    const env = loadEnvironment();
    const apiKey = input.apiKey?.trim() || env.BPS_WEB_API_KEY?.trim();
    if (!apiKey) {
      throw new AppError(
        "API Key WebAPI BPS belum dikonfigurasi. Daftar gratis di https://webapi.bps.go.id lalu masukkan API Key atau set variabel BPS_WEB_API_KEY.",
        400,
        "BPS_API_KEY_REQUIRED",
      );
    }

    const baseUrl = `https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/${encodeURIComponent(input.domain)}/var/${input.varId}/key/${encodeURIComponent(apiKey)}/`;
    const maskedUrl = baseUrl.replace(encodeURIComponent(apiKey), "***");

    const response = await fetch(baseUrl);
    if (!response.ok) {
      throw new AppError(
        `Gagal menghubungi WebAPI BPS (HTTP ${response.status}). Periksa API Key dan ID Variabel BPS Anda.`,
        502,
        "BPS_UPSTREAM_ERROR",
      );
    }

    const payload = (await response.json()) as {
      status?: string;
      "data-availability"?: string;
      vervar?: Array<{ val: number; label: string }>;
      tahun?: Array<{ val: number; label: string }>;
      turvar?: Array<{ val: number; label: string }>;
      datacontent?: Record<string, number>;
    };

    if (payload.status !== "OK" || !Array.isArray(payload.vervar) || !payload.datacontent) {
      throw new AppError(
        "Respons WebAPI BPS tidak memuat dataset tabel dinamis IKK yang valid.",
        502,
        "BPS_INVALID_PAYLOAD",
      );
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

    let updatedCount = 0;
    let createdCount = 0;

    for (const regionItem of payload.vervar) {
      const rawLabel = regionItem.label.replace(/<[^>]+>/g, "").trim();
      if (!rawLabel || rawLabel.toLowerCase() === "indonesia") continue;

      const keyCandidates = targetYearObj
        ? [
            `${regionItem.val}${input.varId}${turvarCode}${targetYearObj.val}0`,
            `${regionItem.val}${input.varId}${turvarCode}${targetYearObj.val}`,
          ]
        : [];
      const fallbackKey = Object.keys(payload.datacontent).find((k) =>
        k.startsWith(`${regionItem.val}${input.varId}`),
      );

      let score: number | undefined;
      for (const candidate of keyCandidates) {
        if (typeof payload.datacontent[candidate] === "number") {
          score = payload.datacontent[candidate];
          break;
        }
      }
      if (score === undefined && fallbackKey && typeof payload.datacontent[fallbackKey] === "number") {
        score = payload.datacontent[fallbackKey];
      }

      if (score === undefined || !Number.isFinite(score) || score <= 0) {
        continue;
      }

      const matched = existingByRegion.get(rawLabel.toLowerCase());
      if (matched) {
        await ikkRepository.update(
          matched.id,
          {
            ikkScore: Number(score.toFixed(2)),
            referenceCity: input.referenceCity,
            referenceYear: targetYear,
            source: "BPS_WEBAPI",
          },
          actor.uid,
        );
        updatedCount += 1;
      } else {
        await ikkRepository.create(
          {
            provinceName: rawLabel,
            regionName: rawLabel,
            ikkScore: Number(score.toFixed(2)),
            referenceCity: input.referenceCity,
            referenceYear: targetYear,
            source: "BPS_WEBAPI",
          },
          actor.uid,
        );
        createdCount += 1;
      }
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "IKK_BPS_SYNCED",
      entityType: "ikk_regions",
      entityId: "bps-webapi",
      summary: `Sinkronisasi WebAPI BPS (var ${input.varId}): ${createdCount} baru, ${updatedCount} diperbarui`,
    });

    return {
      syncedCount: createdCount + updatedCount,
      createdCount,
      updatedCount,
      referenceYear: targetYear,
      endpointUrl: maskedUrl,
    };
  }
}

export const ikkService = new IkkService();
