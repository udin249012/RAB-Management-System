import { z } from "zod";
import { ProjectStatus, RabStatus } from "@rab/shared-types";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
});

export const nonNegativeNumberSchema = z.coerce
  .number()
  .finite()
  .min(0, "Nilai tidak boleh negatif");

export const positiveNumberSchema = z.coerce
  .number()
  .finite()
  .gt(0, "Nilai harus lebih besar dari 0");

export const percentageSchema = z.coerce
  .number()
  .finite()
  .min(0, "Persentase minimal 0%")
  .max(100, "Persentase maksimal 100%");

export const projectStatusSchema = z.nativeEnum(ProjectStatus);
export const rabStatusSchema = z.nativeEnum(RabStatus);

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username minimal 3 karakter")
  .max(40, "Username maksimal 40 karakter")
  .regex(
    /^[a-z0-9._-]+$/,
    "Username hanya boleh huruf, angka, titik, garis bawah (_), atau strip (-)",
  );

export const usernameLookupSchema = z.object({
  username: usernameSchema,
});

export const loginIdentifierSchema = z
  .string()
  .trim()
  .min(3, "Masukkan email atau username yang valid")
  .refine(
    (val) =>
      val.includes("@")
        ? z.string().email().safeParse(val).success
        : /^[a-zA-Z0-9._-]{3,40}$/.test(val),
    "Masukkan email atau username yang valid",
  );

export const loginFormSchema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string().min(6, "Password minimal 6 karakter"),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type UsernameLookupInput = z.infer<typeof usernameLookupSchema>;
export type LoginFormInput = z.infer<typeof loginFormSchema>;
