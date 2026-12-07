import { Router } from "express";
import multer from "multer";
import {
  ikkBpsConfigSchema,
  ikkBpsSyncSchema,
  ikkRegionCreateSchema,
  ikkRegionUpdateSchema,
} from "@rab/shared-validation";
import { adminMiddleware } from "../../middlewares/adminMiddleware.js";
import { authMiddleware } from "../../middlewares/authMiddleware.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import { AppError } from "../../utils/AppError.js";
import {
  createIkkRegionController,
  deleteIkkRegionController,
  downloadIkkTemplateController,
  getIkkSyncStatusController,
  importIkkExcelController,
  listIkkRegionsController,
  syncIkkBpsController,
  updateIkkRegionController,
  updateIkkSyncConfigController,
} from "./ikk.controller.js";

const ikkExcelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isXlsx = file.originalname.toLowerCase().endsWith(".xlsx");
    if (!isXlsx) {
      cb(new AppError("Hanya file format .xlsx yang didukung untuk import IKK", 400, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  },
});

export const ikkRouter: Router = Router();

ikkRouter.use(authMiddleware, adminMiddleware);
ikkRouter.get("/", listIkkRegionsController);
ikkRouter.get("/sync-status", getIkkSyncStatusController);
ikkRouter.put("/sync-config", validateBody(ikkBpsConfigSchema), updateIkkSyncConfigController);
ikkRouter.get("/template", downloadIkkTemplateController);
ikkRouter.post("/import", ikkExcelUpload.single("file"), importIkkExcelController);
ikkRouter.post("/sync-bps", validateBody(ikkBpsSyncSchema), syncIkkBpsController);
ikkRouter.post("/", validateBody(ikkRegionCreateSchema), createIkkRegionController);
ikkRouter.patch("/:id", validateBody(ikkRegionUpdateSchema), updateIkkRegionController);
ikkRouter.delete("/:id", deleteIkkRegionController);
