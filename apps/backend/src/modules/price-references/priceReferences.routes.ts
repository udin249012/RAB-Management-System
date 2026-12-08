import { Router } from "express";
import multer from "multer";
import {
  bangunJakartaCatalogQuerySchema,
  bangunJakartaHspQuerySchema,
  copyBangunJakartaHspSchema,
  copyReferenceMaterialsSchema,
  regionalPriceCreateSchema,
  regionalPriceListQuerySchema,
  regionalPriceUpdateSchema,
} from "@rab/shared-validation";
import { adminMiddleware } from "../../middlewares/adminMiddleware.js";
import { authMiddleware } from "../../middlewares/authMiddleware.js";
import { validateBody, validateQuery } from "../../middlewares/validateRequest.js";
import { AppError } from "../../utils/AppError.js";
import {
  copyBangunJakartaHspController,
  copyReferenceMaterialsController,
  createRegionalPriceController,
  deleteRegionalPriceController,
  downloadRegionalTemplateController,
  getBangunJakartaHspDetailController,
  getPublicJabodetabekOverviewController,
  importRegionalExcelController,
  listBangunJakartaCatalogController,
  listBangunJakartaHspCategoriesController,
  listBangunJakartaHspController,
  listRegionalPricesController,
  updateRegionalPriceController,
} from "./priceReferences.controller.js";

const regionalExcelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith(".xlsx")) {
      cb(new AppError("Hanya file format .xlsx yang didukung untuk import SSH/HSPK", 400, "INVALID_FILE_TYPE"));
      return;
    }
    cb(null, true);
  },
});

export const priceReferencesRouter: Router = Router();

// Public Jabodetabek reference benchmarks & Bangun Jakarta read-only search (no internal RAB data exposed)
priceReferencesRouter.get("/public-overview", getPublicJabodetabekOverviewController);
priceReferencesRouter.get(
  "/public-catalog",
  validateQuery(bangunJakartaCatalogQuerySchema),
  listBangunJakartaCatalogController,
);
priceReferencesRouter.get(
  "/public-hsp",
  validateQuery(bangunJakartaHspQuerySchema),
  listBangunJakartaHspController,
);
priceReferencesRouter.get(
  "/public-regional",
  validateQuery(regionalPriceListQuerySchema),
  listRegionalPricesController,
);

priceReferencesRouter.use(authMiddleware, adminMiddleware);

priceReferencesRouter.get(
  "/bangun-jakarta/katalog",
  validateQuery(bangunJakartaCatalogQuerySchema),
  listBangunJakartaCatalogController,
);
priceReferencesRouter.get(
  "/bangun-jakarta/hsp-categories",
  listBangunJakartaHspCategoriesController,
);
priceReferencesRouter.get(
  "/bangun-jakarta/hsp",
  validateQuery(bangunJakartaHspQuerySchema),
  listBangunJakartaHspController,
);
priceReferencesRouter.get("/bangun-jakarta/hsp/:id", getBangunJakartaHspDetailController);
priceReferencesRouter.post(
  "/copy-materials",
  validateBody(copyReferenceMaterialsSchema),
  copyReferenceMaterialsController,
);
priceReferencesRouter.post(
  "/copy-hsp",
  validateBody(copyBangunJakartaHspSchema),
  copyBangunJakartaHspController,
);

priceReferencesRouter.get(
  "/regional",
  validateQuery(regionalPriceListQuerySchema),
  listRegionalPricesController,
);
priceReferencesRouter.get("/regional/template", downloadRegionalTemplateController);
priceReferencesRouter.post(
  "/regional/import",
  regionalExcelUpload.single("file"),
  importRegionalExcelController,
);
priceReferencesRouter.post(
  "/regional",
  validateBody(regionalPriceCreateSchema),
  createRegionalPriceController,
);
priceReferencesRouter.patch(
  "/regional/:id",
  validateBody(regionalPriceUpdateSchema),
  updateRegionalPriceController,
);
priceReferencesRouter.delete("/regional/:id", deleteRegionalPriceController);
