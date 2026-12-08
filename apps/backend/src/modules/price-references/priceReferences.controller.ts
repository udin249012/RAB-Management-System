import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse.js";
import { AppError } from "../../utils/AppError.js";
import { priceReferencesService } from "./priceReferences.service.js";

export async function getPublicJabodetabekOverviewController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const overview = await priceReferencesService.getPublicJabodetabekOverview();
    sendSuccess(res, overview);
  } catch (error) {
    next(error);
  }
}

export async function listBangunJakartaCatalogController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as Parameters<
      typeof priceReferencesService.listBangunJakartaCatalog
    >[0];
    const result = await priceReferencesService.listBangunJakartaCatalog(query);
    sendSuccess(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function listBangunJakartaHspCategoriesController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const items = await priceReferencesService.listBangunJakartaHspCategories();
    sendSuccess(res, items);
  } catch (error) {
    next(error);
  }
}

export async function listBangunJakartaHspController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as Parameters<
      typeof priceReferencesService.listBangunJakartaHsp
    >[0];
    const result = await priceReferencesService.listBangunJakartaHsp(query);
    sendSuccess(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getBangunJakartaHspDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const hspId = Number(req.params.id);
    if (!Number.isInteger(hspId) || hspId <= 0) {
      throw new AppError("ID HSP tidak valid", 400, "INVALID_ID");
    }
    const detail = await priceReferencesService.getBangunJakartaHspDetail(hspId);
    sendSuccess(res, detail);
  } catch (error) {
    next(error);
  }
}

export async function copyReferenceMaterialsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await priceReferencesService.copyMaterialsToCatalog(req.body, req.adminUser!);
    sendSuccess(res, result, 200, undefined, "Item referensi berhasil disalin ke Katalog Barang");
  } catch (error) {
    next(error);
  }
}

export async function copyBangunJakartaHspController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await priceReferencesService.copyBangunJakartaHspToAhsp(
      req.body.hspId,
      req.adminUser!,
    );
    const message = result.alreadyExisted
      ? `AHSP ${result.ahspCode} sudah tersedia di daftar AHSP Anda`
      : `HSP berhasil disalin ke AHSP (${result.ahspCode})`;
    sendSuccess(res, result, result.alreadyExisted ? 200 : 201, undefined, message);
  } catch (error) {
    next(error);
  }
}

export async function listRegionalPricesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const query = req.query as unknown as Parameters<
      typeof priceReferencesService.listRegionalPrices
    >[0];
    const result = await priceReferencesService.listRegionalPrices(query);
    sendSuccess(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function createRegionalPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await priceReferencesService.createRegionalPrice(req.body, req.adminUser!);
    sendSuccess(res, created, 201, undefined, "Data harga acuan wilayah berhasil ditambahkan");
  } catch (error) {
    next(error);
  }
}

export async function updateRegionalPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await priceReferencesService.updateRegionalPrice(
      String(req.params.id),
      req.body,
      req.adminUser!,
    );
    sendSuccess(res, updated, 200, undefined, "Data harga acuan wilayah berhasil diperbarui");
  } catch (error) {
    next(error);
  }
}

export async function deleteRegionalPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await priceReferencesService.deleteRegionalPrice(String(req.params.id), req.adminUser!);
    sendSuccess(res, { deleted: true }, 200, undefined, "Data harga acuan wilayah berhasil dihapus");
  } catch (error) {
    next(error);
  }
}

export async function downloadRegionalTemplateController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const buffer = await priceReferencesService.generateRegionalTemplateExcel();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", 'attachment; filename="template-ssh-jabodetabek.xlsx"');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function importRegionalExcelController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.file) {
      throw new AppError("File Excel (.xlsx) wajib diunggah", 400, "FILE_REQUIRED");
    }
    const result = await priceReferencesService.importRegionalExcel(
      req.file.buffer,
      req.adminUser!,
    );
    sendSuccess(res, result, 200, undefined, "Import Excel SSH/HSPK wilayah selesai diproses");
  } catch (error) {
    next(error);
  }
}
