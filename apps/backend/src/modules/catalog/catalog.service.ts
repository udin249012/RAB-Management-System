import ExcelJS from "exceljs";
import {
  PriceSource,
  type AdminUser,
  type Material,
  type MaterialCategory,
  type PaginationMeta,
  type Unit,
  type WorkCategory,
  type WorkItem,
} from "@rab/shared-types";
import {
  materialCreateSchema,
  type MaterialCategoryCreateInput,
  type MaterialCategoryUpdateInput,
  type MaterialCreateInput,
  type MaterialListQuery,
  type MaterialUpdateInput,
  type UnitCreateInput,
  type UnitUpdateInput,
  type WorkCategoryCreateInput,
  type WorkCategoryUpdateInput,
  type WorkItemCreateInput,
  type WorkItemListQuery,
  type WorkItemUpdateInput,
} from "@rab/shared-validation";
import { activityLogService } from "../../services/activityLog.service.js";
import { numberingService } from "../../services/numbering.service.js";
import { AppError } from "../../utils/AppError.js";
import { paginateArray } from "../../utils/pagination.js";
import {
  materialCategoryRepository,
  materialRepository,
  unitRepository,
  workCategoryRepository,
  workItemRepository,
} from "./catalog.repository.js";

export interface MaterialImportResult {
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: Array<{ row: number; message: string }>;
}

const MATERIAL_EXCEL_COLUMNS: Array<Partial<ExcelJS.Column>> = [
  { header: "Kode Item", key: "code", width: 16 },
  { header: "Nama Item", key: "name", width: 34 },
  { header: "Kode Kategori", key: "categoryCode", width: 16 },
  { header: "Nama Kategori", key: "categoryName", width: 24 },
  { header: "Kode / Simbol Satuan", key: "unitCode", width: 20 },
  { header: "Harga Satuan", key: "unitPrice", width: 20 },
  { header: "Merek", key: "brand", width: 18 },
  { header: "Spesifikasi", key: "specification", width: 32 },
  { header: "Supplier", key: "supplier", width: 24 },
  { header: "Status", key: "status", width: 14 },
  { header: "Subkategori", key: "subcategory", width: 22 },
  { header: "Tipe / Model", key: "modelType", width: 20 },
  { header: "Sumber Harga", key: "priceSource", width: 20 },
  { header: "Kontak Vendor", key: "vendorContact", width: 20 },
  { header: "Catatan", key: "notes", width: 28 },
];

const PRICE_SOURCE_LABEL_MAP: Record<PriceSource, string> = {
  [PriceSource.MANUAL]: "Input Manual",
  [PriceSource.SURVEY]: "Survei Harga",
  [PriceSource.VENDOR_QUOTE]: "Penawaran Vendor",
};

function getExcelCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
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

function parseExcelPriceSource(raw: string): PriceSource {
  const norm = raw.trim().toUpperCase();
  if (!norm) return PriceSource.MANUAL;
  if (norm === PriceSource.SURVEY || norm.includes("SURVEI") || norm.includes("SURVEY")) {
    return PriceSource.SURVEY;
  }
  if (norm === PriceSource.VENDOR_QUOTE || norm.includes("VENDOR") || norm.includes("PENAWARAN")) {
    return PriceSource.VENDOR_QUOTE;
  }
  return PriceSource.MANUAL;
}

function styleMaterialSheetHeader(sheet: ExcelJS.Worksheet): void {
  const headerRow = sheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
    cell.alignment = {
      vertical: "middle",
      horizontal: colNumber === 6 ? "right" : colNumber === 10 ? "center" : "left",
      wrapText: true,
    };
    cell.border = {
      top: { style: "thin", color: { argb: "FF0F2B5C" } },
      left: { style: "thin", color: { argb: "FF1E3A8A" } },
      bottom: { style: "thin", color: { argb: "FF0F2B5C" } },
      right: { style: "thin", color: { argb: "FF1E3A8A" } },
    };
  });
}

export class CatalogService {
  // ---------------- UNITS ----------------
  async listUnits(): Promise<Unit[]> {
    return unitRepository.findAll();
  }

  async createUnit(input: UnitCreateInput, actor: AdminUser): Promise<Unit> {
    const duplicate = await unitRepository.existsByField("code", input.code);
    if (duplicate) {
      throw new AppError(`Kode satuan "${input.code}" sudah digunakan`, 409, "CONFLICT");
    }
    const created = await unitRepository.create(input, actor.uid);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "UNIT_CREATED",
      entityType: "units",
      entityId: created.id,
      summary: `Menambahkan satuan ${created.name} (${created.symbol})`,
    });
    return created;
  }

  async updateUnit(id: string, input: UnitUpdateInput, actor: AdminUser): Promise<Unit> {
    if (input.code) {
      const duplicate = await unitRepository.existsByField("code", input.code, id);
      if (duplicate) {
        throw new AppError(`Kode satuan "${input.code}" sudah digunakan`, 409, "CONFLICT");
      }
    }
    const updated = await unitRepository.update(id, input, actor.uid);
    if (!updated) {
      throw new AppError("Satuan tidak ditemukan", 404, "NOT_FOUND");
    }
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "UNIT_UPDATED",
      entityType: "units",
      entityId: updated.id,
      summary: `Memperbarui satuan ${updated.name}`,
    });
    return updated;
  }

  async deleteUnit(id: string, actor: AdminUser): Promise<void> {
    const existing = await unitRepository.findById(id);
    if (!existing) {
      throw new AppError("Satuan tidak ditemukan", 404, "NOT_FOUND");
    }
    if (await unitRepository.isReferenced(id)) {
      throw new AppError(
        "Satuan masih digunakan pada katalog atau AHSP. Nonaktifkan statusnya jika tidak lagi dipakai.",
        409,
        "CONFLICT",
      );
    }
    await unitRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "UNIT_DELETED",
      entityType: "units",
      entityId: id,
      summary: `Menghapus satuan ${existing.name}`,
    });
  }

  // ---------------- MATERIAL CATEGORIES ----------------
  async listMaterialCategories(): Promise<MaterialCategory[]> {
    return materialCategoryRepository.findAll();
  }

  async createMaterialCategory(
    input: MaterialCategoryCreateInput,
    actor: AdminUser,
  ): Promise<MaterialCategory> {
    if (await materialCategoryRepository.existsByField("code", input.code)) {
      throw new AppError(`Kode kategori "${input.code}" sudah digunakan`, 409, "CONFLICT");
    }
    const created = await materialCategoryRepository.create(input, actor.uid);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "MATERIAL_CATEGORY_CREATED",
      entityType: "material_categories",
      entityId: created.id,
      summary: `Menambahkan kategori material ${created.name}`,
    });
    return created;
  }

  async updateMaterialCategory(
    id: string,
    input: MaterialCategoryUpdateInput,
    actor: AdminUser,
  ): Promise<MaterialCategory> {
    if (input.code && (await materialCategoryRepository.existsByField("code", input.code, id))) {
      throw new AppError(`Kode kategori "${input.code}" sudah digunakan`, 409, "CONFLICT");
    }
    const updated = await materialCategoryRepository.update(id, input, actor.uid);
    if (!updated) {
      throw new AppError("Kategori material tidak ditemukan", 404, "NOT_FOUND");
    }
    return updated;
  }

  async deleteMaterialCategory(id: string, actor: AdminUser): Promise<void> {
    const existing = await materialCategoryRepository.findById(id);
    if (!existing) {
      throw new AppError("Kategori material tidak ditemukan", 404, "NOT_FOUND");
    }
    if (await materialCategoryRepository.isReferenced(id)) {
      throw new AppError("Kategori masih digunakan oleh item material/peralatan", 409, "CONFLICT");
    }
    await materialCategoryRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "MATERIAL_CATEGORY_DELETED",
      entityType: "material_categories",
      entityId: id,
      summary: `Menghapus kategori material ${existing.name}`,
    });
  }

  // ---------------- MATERIALS & EQUIPMENT ----------------
  async listMaterials(
    query: MaterialListQuery,
  ): Promise<{ items: Material[]; meta: PaginationMeta }> {
    const [allMaterials, categories] = await Promise.all([
      materialRepository.findAll(),
      materialCategoryRepository.findAll(),
    ]);
    const categoryGroupMap = new Map(categories.map((c) => [c.id, c.group]));

    const searchLower = query.search?.toLowerCase();
    const filtered = allMaterials.filter((item) => {
      if (query.categoryId && item.categoryId !== query.categoryId) return false;
      if (query.group && categoryGroupMap.get(item.categoryId) !== query.group) return false;
      if (query.isActive !== undefined && item.isActive !== query.isActive) return false;
      if (searchLower) {
        const haystack = [
          item.code,
          item.name,
          item.subcategory,
          item.brand,
          item.modelType,
          item.specification,
          item.supplier,
          item.vendorContact,
          item.notes,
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

  async getMaterialById(id: string): Promise<Material> {
    const found = await materialRepository.findById(id);
    if (!found) {
      throw new AppError("Item material/peralatan tidak ditemukan", 404, "NOT_FOUND");
    }
    return found;
  }

  async createMaterial(input: MaterialCreateInput, actor: AdminUser): Promise<Material> {
    const requestedCode = input.code?.trim();
    const [codeExists, category, unit] = await Promise.all([
      requestedCode ? materialRepository.existsByField("code", requestedCode) : Promise.resolve(false),
      materialCategoryRepository.findById(input.categoryId),
      unitRepository.findById(input.unitId),
    ]);

    if (codeExists) {
      throw new AppError(`Kode item "${requestedCode}" sudah digunakan`, 409, "CONFLICT");
    }
    if (!category) {
      throw new AppError("Kategori material tidak ditemukan", 400, "INVALID_REFERENCE");
    }
    if (!unit) {
      throw new AppError("Satuan tidak ditemukan", 400, "INVALID_REFERENCE");
    }

    const code = requestedCode || (await numberingService.nextMaterialCode());
    const now = new Date().toISOString();
    const created = await materialRepository.create(
      {
        ...input,
        code,
        priceSource: input.priceSource ?? PriceSource.MANUAL,
        priceUpdatedAt: now,
        priceHistory: [
          {
            previousPrice: 0,
            newPrice: input.unitPrice,
            changedAt: now,
            changedBy: actor.email,
            reason: "Harga awal katalog",
          },
        ],
      },
      actor.uid,
    );

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "MATERIAL_CREATED",
      entityType: "materials",
      entityId: created.id,
      summary: `Menambahkan material/peralatan ${created.code} - ${created.name}`,
    });

    return created;
  }

  async updateMaterial(
    id: string,
    input: MaterialUpdateInput,
    actor: AdminUser,
  ): Promise<Material> {
    const existing = await materialRepository.findById(id);
    if (!existing) {
      throw new AppError("Item material/peralatan tidak ditemukan", 404, "NOT_FOUND");
    }

    if (input.code && (await materialRepository.existsByField("code", input.code, id))) {
      throw new AppError(`Kode item "${input.code}" sudah digunakan`, 409, "CONFLICT");
    }
    if (input.categoryId && !(await materialCategoryRepository.findById(input.categoryId))) {
      throw new AppError("Kategori material tidak ditemukan", 400, "INVALID_REFERENCE");
    }
    if (input.unitId && !(await unitRepository.findById(input.unitId))) {
      throw new AppError("Satuan tidak ditemukan", 400, "INVALID_REFERENCE");
    }

    const { priceChangeReason, ...fieldsToUpdate } = input;
    let nextPriceHistory = existing.priceHistory ?? [];
    let nextPriceUpdatedAt = existing.priceUpdatedAt;

    if (fieldsToUpdate.unitPrice !== undefined && fieldsToUpdate.unitPrice !== existing.unitPrice) {
      const now = new Date().toISOString();
      nextPriceUpdatedAt = now;
      nextPriceHistory = [
        {
          previousPrice: existing.unitPrice,
          newPrice: fieldsToUpdate.unitPrice,
          changedAt: now,
          changedBy: actor.email,
          reason: priceChangeReason || "Pembaruan harga satuan",
        },
        ...nextPriceHistory,
      ];
    }

    const updated = await materialRepository.update(
      id,
      {
        ...fieldsToUpdate,
        ...(nextPriceUpdatedAt ? { priceUpdatedAt: nextPriceUpdatedAt } : {}),
        priceHistory: nextPriceHistory,
      },
      actor.uid,
    );
    if (!updated) {
      throw new AppError("Item material/peralatan tidak ditemukan", 404, "NOT_FOUND");
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "MATERIAL_UPDATED",
      entityType: "materials",
      entityId: updated.id,
      summary: `Memperbarui material/peralatan ${updated.code} - ${updated.name}`,
    });

    return updated;
  }

  async deleteMaterial(id: string, actor: AdminUser): Promise<void> {
    const existing = await materialRepository.findById(id);
    if (!existing) {
      throw new AppError("Item material/peralatan tidak ditemukan", 404, "NOT_FOUND");
    }
    if (await materialRepository.isReferenced(id)) {
      throw new AppError(
        "Item masih digunakan pada analisis AHSP. Nonaktifkan item jika tidak lagi dipakai.",
        409,
        "CONFLICT",
      );
    }
    await materialRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "MATERIAL_DELETED",
      entityType: "materials",
      entityId: id,
      summary: `Menghapus material/peralatan ${existing.code} - ${existing.name}`,
    });
  }

  async exportMaterialsExcel(): Promise<Buffer> {
    const [materials, categories, units] = await Promise.all([
      materialRepository.findAll(),
      materialCategoryRepository.findAll(),
      unitRepository.findAll(),
    ]);

    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const unitMap = new Map(units.map((u) => [u.id, u]));

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RAB Management System";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("Katalog Barang Kantor", {
      views: [{ state: "frozen", ySplit: 1, showGridLines: true }],
    });

    sheet.columns = MATERIAL_EXCEL_COLUMNS;
    styleMaterialSheetHeader(sheet);
    sheet.autoFilter = "A1:O1";

    materials.forEach((item, idx) => {
      const cat = categoryMap.get(item.categoryId);
      const unit = unitMap.get(item.unitId);
      const dataRow = sheet.addRow({
        code: item.code,
        name: item.name,
        categoryCode: cat?.code ?? "",
        categoryName: cat?.name ?? "",
        unitCode: unit?.code ?? unit?.symbol ?? "",
        unitPrice: item.unitPrice,
        brand: item.brand ?? "",
        specification: item.specification ?? "",
        supplier: item.supplier ?? "",
        status: item.isActive ? "AKTIF" : "NONAKTIF",
        subcategory: item.subcategory ?? "",
        modelType: item.modelType ?? "",
        priceSource: item.priceSource ? PRICE_SOURCE_LABEL_MAP[item.priceSource] : "Input Manual",
        vendorContact: item.vendorContact ?? "",
        notes: item.notes ?? "",
      });
      dataRow.height = 21;
      const isOdd = idx % 2 === 1;
      dataRow.eachCell((cell, colNumber) => {
        cell.font = {
          name: "Calibri",
          bold: colNumber === 10,
          size: 10,
          color: {
            argb:
              colNumber === 10
                ? item.isActive
                  ? "FF047857"
                  : "FF64748B"
                : "FF0F172A",
          },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: isOdd ? "FFF8FAFC" : "FFFFFFFF" },
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: colNumber === 6 ? "right" : colNumber === 10 ? "center" : "left",
          wrapText: colNumber === 2 || colNumber === 8 || colNumber === 15,
        };
      });
      dataRow.getCell(6).numFmt = '"Rp "#,##0';
    });

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async generateMaterialsTemplateExcel(): Promise<Buffer> {
    const [categories, units] = await Promise.all([
      materialCategoryRepository.findAll(),
      unitRepository.findAll(),
    ]);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "RAB Management System";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Template Import Barang", {
      views: [{ state: "frozen", ySplit: 1, showGridLines: true }],
    });
    sheet.columns = MATERIAL_EXCEL_COLUMNS;
    styleMaterialSheetHeader(sheet);

    const sampleCategory = categories[0];
    const sampleUnit = units[0];
    const sampleRow = sheet.addRow({
      code: "",
      name: "Kursi Kerja Ergonomis",
      categoryCode: sampleCategory?.code ?? "FURN",
      categoryName: sampleCategory?.name ?? "Furniture",
      unitCode: sampleUnit?.symbol ?? sampleUnit?.code ?? "unit",
      unitPrice: 1850000,
      brand: "Informa",
      specification: "Sandaran jaring, hidrolik, sandaran tangan",
      supplier: "PT Mitra Kantor",
      status: "AKTIF",
      subcategory: "Furnitur Ruang Kerja",
      modelType: "Ergotec LX-900",
      priceSource: "Penawaran Vendor",
      vendorContact: "0812-3456-7890",
      notes: "Contoh baris — edit atau hapus sebelum import",
    });
    sampleRow.height = 22;
    sampleRow.eachCell((cell, colNumber) => {
      cell.font = { name: "Calibri", size: 10, color: { argb: "FF334155" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 6 ? "right" : colNumber === 10 ? "center" : "left",
      };
    });
    sampleRow.getCell(6).numFmt = '"Rp "#,##0';

    // Reference Guide Sheet
    const refSheet = workbook.addWorksheet("Panduan & Referensi");
    refSheet.columns = [
      { header: "Kode Kategori", width: 18 },
      { header: "Nama Kategori", width: 28 },
      { header: " ", width: 6 },
      { header: "Kode Satuan", width: 16 },
      { header: "Simbol Satuan", width: 16 },
      { header: "Nama Satuan", width: 24 },
    ];
    const refHeader = refSheet.getRow(1);
    refHeader.height = 24;
    refHeader.eachCell((cell, colNumber) => {
      if (colNumber === 3) return;
      cell.font = { name: "Calibri", bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2B5C" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });

    const maxRefRows = Math.max(categories.length, units.length);
    for (let i = 0; i < maxRefRows; i += 1) {
      const cat = categories[i];
      const unit = units[i];
      const row = refSheet.addRow([
        cat?.code ?? "",
        cat?.name ?? "",
        "",
        unit?.code ?? "",
        unit?.symbol ?? "",
        unit?.name ?? "",
      ]);
      row.height = 19;
    }

    refSheet.addRow([]);
    refSheet.addRow(["Petunjuk Import:"]).font = { bold: true };
    refSheet.addRow(["1. Kosongkan kolom Kode Item jika ingin membuat kode otomatis (BRG-XXXX)."]);
    refSheet.addRow(["2. Kategori dapat diisi Kode Kategori (kolom C) atau Nama Kategori (kolom D)."]);
    refSheet.addRow(["3. Satuan dapat diisi Kode Satuan, Simbol (mis. bh, unit, pcs), atau Nama Satuan."]);
    refSheet.addRow(["4. Sumber Harga yang didukung: Input Manual, Survei Harga, Penawaran Vendor."]);
    refSheet.addRow(["5. Simpan file dalam format .xlsx sebelum diunggah."]);

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async importMaterialsExcel(buffer: Buffer, actor: AdminUser): Promise<MaterialImportResult> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new AppError("File Excel tidak memiliki worksheet", 400, "INVALID_EXCEL");
    }

    const [categories, units] = await Promise.all([
      materialCategoryRepository.findAll(),
      unitRepository.findAll(),
    ]);
    const categoryByCode = new Map(categories.map((c) => [c.code.trim().toUpperCase(), c]));
    const categoryByName = new Map(categories.map((c) => [c.name.trim().toLowerCase(), c]));
    const unitByCode = new Map(units.map((u) => [u.code.trim().toUpperCase(), u]));
    const unitBySymbol = new Map(units.map((u) => [u.symbol.trim().toLowerCase(), u]));
    const unitByName = new Map(units.map((u) => [u.name.trim().toLowerCase(), u]));

    const result: MaterialImportResult = {
      createdCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      errors: [],
    };

    const rowCount = sheet.rowCount;
    for (let rowIndex = 2; rowIndex <= rowCount; rowIndex += 1) {
      const row = sheet.getRow(rowIndex);
      const code = getExcelCellText(row.getCell(1));
      const name = getExcelCellText(row.getCell(2));
      const categoryCode = getExcelCellText(row.getCell(3)).toUpperCase();
      const categoryName = getExcelCellText(row.getCell(4));
      const unitRaw = getExcelCellText(row.getCell(5));
      const unitPriceRaw = parseExcelPrice(row.getCell(6));
      const brand = getExcelCellText(row.getCell(7)) || undefined;
      const specification = getExcelCellText(row.getCell(8)) || undefined;
      const supplier = getExcelCellText(row.getCell(9)) || undefined;
      const statusRaw = (getExcelCellText(row.getCell(10)) || "AKTIF").toUpperCase();
      const subcategory = getExcelCellText(row.getCell(11)) || undefined;
      const modelType = getExcelCellText(row.getCell(12)) || undefined;
      const priceSourceRaw = getExcelCellText(row.getCell(13));
      const vendorContact = getExcelCellText(row.getCell(14)) || undefined;
      const notes = getExcelCellText(row.getCell(15)) || undefined;

      if (!code && !name) {
        continue;
      }

      const category =
        (categoryCode ? categoryByCode.get(categoryCode) : undefined) ??
        (categoryName ? categoryByName.get(categoryName.toLowerCase()) : undefined) ??
        (categoryCode ? categoryByName.get(categoryCode.toLowerCase()) : undefined);

      const unit =
        (unitRaw ? unitByCode.get(unitRaw.toUpperCase()) : undefined) ??
        (unitRaw ? unitBySymbol.get(unitRaw.toLowerCase()) : undefined) ??
        (unitRaw ? unitByName.get(unitRaw.toLowerCase()) : undefined);

      if (!category) {
        result.skippedCount += 1;
        result.errors.push({
          row: rowIndex,
          message: `Kategori "${categoryCode || categoryName || "-"}" tidak ditemukan`,
        });
        continue;
      }
      if (!unit) {
        result.skippedCount += 1;
        result.errors.push({
          row: rowIndex,
          message: `Satuan "${unitRaw || "-"}" tidak ditemukan`,
        });
        continue;
      }

      const parsed = materialCreateSchema.safeParse({
        code,
        name,
        categoryId: category.id,
        subcategory,
        unitId: unit.id,
        unitPrice: unitPriceRaw,
        priceSource: parseExcelPriceSource(priceSourceRaw),
        brand,
        modelType,
        specification,
        supplier,
        vendorContact,
        notes,
        isActive: statusRaw !== "NONAKTIF",
      });

      if (!parsed.success) {
        result.skippedCount += 1;
        result.errors.push({
          row: rowIndex,
          message: parsed.error.issues.map((i) => i.message).join(", "),
        });
        continue;
      }

      const existing = parsed.data.code
        ? await materialRepository.findByCode(parsed.data.code)
        : null;
      if (existing) {
        await this.updateMaterial(
          existing.id,
          { ...parsed.data, priceChangeReason: "Import Excel katalog" },
          actor,
        );
        result.updatedCount += 1;
      } else {
        await this.createMaterial(parsed.data, actor);
        result.createdCount += 1;
      }
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "MATERIALS_IMPORTED",
      entityType: "materials",
      entityId: "bulk",
      summary: `Import Excel katalog barang: ${result.createdCount} baru, ${result.updatedCount} diperbarui, ${result.skippedCount} dilewati`,
    });

    return result;
  }

  // ---------------- WORK CATEGORIES ----------------
  async listWorkCategories(): Promise<WorkCategory[]> {
    return workCategoryRepository.findAll();
  }

  async createWorkCategory(
    input: WorkCategoryCreateInput,
    actor: AdminUser,
  ): Promise<WorkCategory> {
    if (await workCategoryRepository.existsByField("code", input.code)) {
      throw new AppError(
        `Kode kategori pekerjaan "${input.code}" sudah digunakan`,
        409,
        "CONFLICT",
      );
    }
    const created = await workCategoryRepository.create(input, actor.uid);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "WORK_CATEGORY_CREATED",
      entityType: "work_categories",
      entityId: created.id,
      summary: `Menambahkan kategori pekerjaan ${created.name}`,
    });
    return created;
  }

  async updateWorkCategory(
    id: string,
    input: WorkCategoryUpdateInput,
    actor: AdminUser,
  ): Promise<WorkCategory> {
    if (input.code && (await workCategoryRepository.existsByField("code", input.code, id))) {
      throw new AppError(
        `Kode kategori pekerjaan "${input.code}" sudah digunakan`,
        409,
        "CONFLICT",
      );
    }
    const updated = await workCategoryRepository.update(id, input, actor.uid);
    if (!updated) {
      throw new AppError("Kategori pekerjaan tidak ditemukan", 404, "NOT_FOUND");
    }
    return updated;
  }

  async deleteWorkCategory(id: string, actor: AdminUser): Promise<void> {
    const existing = await workCategoryRepository.findById(id);
    if (!existing) {
      throw new AppError("Kategori pekerjaan tidak ditemukan", 404, "NOT_FOUND");
    }
    if (await workCategoryRepository.isReferenced(id)) {
      throw new AppError(
        "Kategori pekerjaan masih digunakan oleh katalog pekerjaan",
        409,
        "CONFLICT",
      );
    }
    await workCategoryRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "WORK_CATEGORY_DELETED",
      entityType: "work_categories",
      entityId: id,
      summary: `Menghapus kategori pekerjaan ${existing.name}`,
    });
  }

  // ---------------- WORK ITEMS ----------------
  async listWorkItems(
    query: WorkItemListQuery,
  ): Promise<{ items: WorkItem[]; meta: PaginationMeta }> {
    const [allItems, categories] = await Promise.all([
      workItemRepository.findAll(),
      workCategoryRepository.findAll(),
    ]);
    const categoryTypeMap = new Map(categories.map((c) => [c.id, c.type]));

    const searchLower = query.search?.toLowerCase();
    const filtered = allItems.filter((item) => {
      if (query.categoryId && item.categoryId !== query.categoryId) return false;
      if (query.type && categoryTypeMap.get(item.categoryId) !== query.type) return false;
      if (query.isActive !== undefined && item.isActive !== query.isActive) return false;
      if (searchLower) {
        const haystack = [item.code, item.name, item.description]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(searchLower)) return false;
      }
      return true;
    });

    return paginateArray(filtered, query.page, query.limit);
  }

  async getWorkItemById(id: string): Promise<WorkItem> {
    const found = await workItemRepository.findById(id);
    if (!found) {
      throw new AppError("Item pekerjaan tidak ditemukan", 404, "NOT_FOUND");
    }
    return found;
  }

  async createWorkItem(input: WorkItemCreateInput, actor: AdminUser): Promise<WorkItem> {
    const [codeExists, category, unit] = await Promise.all([
      workItemRepository.existsByField("code", input.code),
      workCategoryRepository.findById(input.categoryId),
      unitRepository.findById(input.unitId),
    ]);

    if (codeExists) {
      throw new AppError(`Kode pekerjaan "${input.code}" sudah digunakan`, 409, "CONFLICT");
    }
    if (!category) {
      throw new AppError("Kategori pekerjaan tidak ditemukan", 400, "INVALID_REFERENCE");
    }
    if (!unit) {
      throw new AppError("Satuan tidak ditemukan", 400, "INVALID_REFERENCE");
    }

    const created = await workItemRepository.create(input, actor.uid);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "WORK_ITEM_CREATED",
      entityType: "work_items",
      entityId: created.id,
      summary: `Menambahkan item pekerjaan ${created.code} - ${created.name}`,
    });
    return created;
  }

  async updateWorkItem(
    id: string,
    input: WorkItemUpdateInput,
    actor: AdminUser,
  ): Promise<WorkItem> {
    if (input.code && (await workItemRepository.existsByField("code", input.code, id))) {
      throw new AppError(`Kode pekerjaan "${input.code}" sudah digunakan`, 409, "CONFLICT");
    }
    if (input.categoryId && !(await workCategoryRepository.findById(input.categoryId))) {
      throw new AppError("Kategori pekerjaan tidak ditemukan", 400, "INVALID_REFERENCE");
    }
    if (input.unitId && !(await unitRepository.findById(input.unitId))) {
      throw new AppError("Satuan tidak ditemukan", 400, "INVALID_REFERENCE");
    }

    const updated = await workItemRepository.update(id, input, actor.uid);
    if (!updated) {
      throw new AppError("Item pekerjaan tidak ditemukan", 404, "NOT_FOUND");
    }

    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "WORK_ITEM_UPDATED",
      entityType: "work_items",
      entityId: updated.id,
      summary: `Memperbarui item pekerjaan ${updated.code} - ${updated.name}`,
    });
    return updated;
  }

  async deleteWorkItem(id: string, actor: AdminUser): Promise<void> {
    const existing = await workItemRepository.findById(id);
    if (!existing) {
      throw new AppError("Item pekerjaan tidak ditemukan", 404, "NOT_FOUND");
    }
    if (await workItemRepository.isReferenced(id)) {
      throw new AppError(
        "Pekerjaan masih terhubung dengan AHSP atau dokumen RAB. Nonaktifkan item jika tidak lagi dipakai.",
        409,
        "CONFLICT",
      );
    }
    await workItemRepository.deleteById(id);
    await activityLogService.record({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "WORK_ITEM_DELETED",
      entityType: "work_items",
      entityId: id,
      summary: `Menghapus item pekerjaan ${existing.code} - ${existing.name}`,
    });
  }
}

export const catalogService = new CatalogService();
