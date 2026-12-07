import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse.js";
import { AppError } from "../../utils/AppError.js";
import { ikkService } from "./ikk.service.js";

export async function listIkkRegionsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const items = await ikkService.listRegions();
    sendSuccess(res, items);
  } catch (error) {
    next(error);
  }
}

export async function createIkkRegionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const created = await ikkService.createRegion(req.body, req.adminUser!);
    sendSuccess(res, created, 201, undefined, "Data wilayah IKK berhasil ditambahkan");
  } catch (error) {
    next(error);
  }
}

export async function updateIkkRegionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await ikkService.updateRegion(String(req.params.id), req.body, req.adminUser!);
    sendSuccess(res, updated, 200, undefined, "Data wilayah IKK berhasil diperbarui");
  } catch (error) {
    next(error);
  }
}

export async function deleteIkkRegionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await ikkService.deleteRegion(String(req.params.id), req.adminUser!);
    sendSuccess(res, { deleted: true }, 200, undefined, "Data wilayah IKK berhasil dihapus");
  } catch (error) {
    next(error);
  }
}

export async function downloadIkkTemplateController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const buffer = await ikkService.generateTemplateExcel();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", 'attachment; filename="template-ikk-bps.xlsx"');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function importIkkExcelController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.file) {
      throw new AppError("File Excel (.xlsx) wajib diunggah", 400, "FILE_REQUIRED");
    }
    const result = await ikkService.importExcel(req.file.buffer, req.adminUser!);
    sendSuccess(res, result, 200, undefined, "Import data IKK Excel selesai diproses");
  } catch (error) {
    next(error);
  }
}

export async function syncIkkBpsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await ikkService.syncFromBpsWebApi(req.body, req.adminUser!);
    sendSuccess(res, result, 200, undefined, "Sinkronisasi data IKK dari WebAPI BPS selesai");
  } catch (error) {
    next(error);
  }
}

export async function getIkkSyncStatusController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await ikkService.getSyncStatus();
    sendSuccess(res, status);
  } catch (error) {
    next(error);
  }
}

export async function updateIkkSyncConfigController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await ikkService.updateSyncConfig(req.body, req.adminUser!);
    sendSuccess(res, status, 200, undefined, "Pengaturan auto-sync BPS berhasil disimpan");
  } catch (error) {
    next(error);
  }
}
