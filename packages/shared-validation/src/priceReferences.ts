import { z } from "zod";
import { paginationQuerySchema, positiveNumberSchema } from "./common.js";

export const regionalPriceItemGroupSchema = z.enum(["MATERIAL", "UPAH", "ALAT", "PEKERJAAN"]);

export const regionalPriceCreateSchema = z.object({
  regionName: z.string().trim().min(2, "Nama wilayah wajib diisi").max(100),
  itemGroup: regionalPriceItemGroupSchema.default("MATERIAL"),
  code: z.string().trim().min(1, "Kode item wajib diisi").max(50),
  name: z.string().trim().min(2, "Nama item wajib diisi").max(220),
  specification: z.string().trim().max(400).optional(),
  unitSymbol: z.string().trim().min(1, "Satuan wajib diisi").max(40),
  unitPrice: positiveNumberSchema,
  year: z.coerce.number().int().min(2020).max(2100).default(2026),
  sourceDocument: z.string().trim().min(2, "Sumber dokumen SSH/HSPK wajib diisi").max(220),
  notes: z.string().trim().max(400).optional(),
});

export const regionalPriceUpdateSchema = regionalPriceCreateSchema.partial();

export const regionalPriceListQuerySchema = paginationQuerySchema.extend({
  regionName: z.string().trim().optional(),
  itemGroup: regionalPriceItemGroupSchema.optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

export const bangunJakartaCatalogQuerySchema = z.object({
  sourceMode: z.enum(["survey", "vendor"]).default("survey"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  search: z.string().trim().optional(),
  kategoriMaterialId: z.coerce.number().int().min(1).max(3).optional(),
});

export const bangunJakartaHspQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  search: z.string().trim().optional(),
  parentPekerjaanId: z.coerce.number().int().positive().optional(),
});

export const copyReferenceMaterialsSchema = z.object({
  items: z
    .array(
      z.object({
        code: z.string().trim().max(60).optional(),
        name: z.string().trim().min(2).max(220),
        unitSymbol: z.string().trim().min(1).max(40),
        unitPrice: positiveNumberSchema,
        categoryLabel: z.string().trim().max(120).optional(),
        itemGroup: regionalPriceItemGroupSchema.optional(),
        brand: z.string().trim().max(120).optional(),
        specification: z.string().trim().max(400).optional(),
        supplier: z.string().trim().max(160).optional(),
        vendorContact: z.string().trim().max(80).optional(),
        sourceReference: z.string().trim().max(240).optional(),
        isVendorQuote: z.boolean().optional(),
      }),
    )
    .min(1, "Pilih minimal 1 item untuk disalin")
    .max(50, "Maksimal 50 item per penyalinan"),
});

export const copyBangunJakartaHspSchema = z.object({
  hspId: z.coerce.number().int().positive("ID HSP Bangun Jakarta tidak valid"),
});

export type RegionalPriceCreateInput = z.infer<typeof regionalPriceCreateSchema>;
export type RegionalPriceUpdateInput = z.infer<typeof regionalPriceUpdateSchema>;
export type RegionalPriceListQuery = z.infer<typeof regionalPriceListQuerySchema>;
export type BangunJakartaCatalogQuery = z.infer<typeof bangunJakartaCatalogQuerySchema>;
export type BangunJakartaHspQuery = z.infer<typeof bangunJakartaHspQuerySchema>;
export type CopyReferenceMaterialsInput = z.infer<typeof copyReferenceMaterialsSchema>;
export type CopyBangunJakartaHspInput = z.infer<typeof copyBangunJakartaHspSchema>;
