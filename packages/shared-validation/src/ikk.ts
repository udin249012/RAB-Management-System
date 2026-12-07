import { z } from "zod";
import { positiveNumberSchema } from "./common.js";

export const ikkRegionCreateSchema = z.object({
  provinceName: z.string().trim().min(2, "Nama provinsi wajib diisi").max(100),
  regionName: z.string().trim().min(2, "Nama kabupaten/kota wajib diisi").max(120),
  ikkScore: positiveNumberSchema.refine((v) => v <= 1000, "Skor IKK maksimal 1000"),
  referenceCity: z.string().trim().min(2).max(100).default("Kota Surabaya"),
  referenceYear: z.coerce.number().int().min(2020).max(2100).default(2025),
});

export const ikkRegionUpdateSchema = ikkRegionCreateSchema.partial();

const optionalPositiveIntSchema = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().int().positive("ID variabel statistik BPS harus berupa angka positif").optional(),
);

const optionalYearSchema = z.preprocess(
  (val) => (val === "" || val === null || val === undefined ? undefined : val),
  z.coerce.number().int().min(2020).max(2100).optional(),
);

export const ikkBpsSyncSchema = z.object({
  apiKey: z.string().trim().optional(),
  domain: z.string().trim().min(4).max(10).default("0000"),
  varId: optionalPositiveIntSchema,
  year: optionalYearSchema,
  referenceCity: z.string().trim().min(2).max(100).default("Kota Surabaya"),
  autoSyncEnabled: z.boolean().optional(),
  saveConfig: z.boolean().optional(),
});

export const ikkBpsConfigSchema = z.object({
  apiKey: z.string().trim().optional(),
  clearSavedKey: z.boolean().optional(),
  autoSyncEnabled: z.boolean().default(true),
  domain: z.string().trim().min(4).max(10).default("0000"),
  varId: optionalPositiveIntSchema,
  referenceCity: z.string().trim().min(2).max(100).default("Kota Surabaya"),
});

export type IkkRegionCreateInput = z.infer<typeof ikkRegionCreateSchema>;
export type IkkRegionUpdateInput = z.infer<typeof ikkRegionUpdateSchema>;
export type IkkBpsSyncInput = z.infer<typeof ikkBpsSyncSchema>;
export type IkkBpsConfigInput = z.infer<typeof ikkBpsConfigSchema>;
