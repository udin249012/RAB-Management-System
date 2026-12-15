import { z } from "zod";

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  FIREBASE_PROJECT_ID: z
    .string()
    .optional()
    .default(() => process.env.VITE_FIREBASE_PROJECT_ID || "")
    .transform((val) => val.replace(/^["']|["']$/g, "").trim()),
  FIREBASE_CLIENT_EMAIL: z
    .string()
    .optional()
    .transform((val) => (val ? val.replace(/^["']|["']$/g, "").trim() : undefined)),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_STORAGE_BUCKET: z
    .string()
    .optional()
    .default(() => process.env.VITE_FIREBASE_STORAGE_BUCKET || "")
    .transform((val) => val.replace(/^["']|["']$/g, "").trim()),
  USE_FIREBASE_EMULATOR: z
    .enum(["true", "false"])
    .default("false")
    .transform((val) => val === "true" && process.env.NODE_ENV !== "production"),
  FIRESTORE_EMULATOR_HOST: z.string().default("127.0.0.1:8080"),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().default("127.0.0.1:9099"),
  FIREBASE_STORAGE_EMULATOR_HOST: z.string().default("127.0.0.1:9199"),
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  OPENAI_API_KEY: z
    .string()
    .optional()
    .transform((val) => (val ? val.replace(/^["']|["']$/g, "").trim() : undefined)),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
});

export type AppEnvironment = z.infer<typeof environmentSchema>;

export function loadEnvironment(): AppEnvironment {
  const parsed = environmentSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}
