import { z } from "zod";

const configurationSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    PUBLIC_BASE_URL: z.string().min(1),
    DEVICE_TOKEN_SECRET: z.string().min(16),
    EVIDENCE_STORAGE_DRIVER: z.enum(["local", "b2"]),
    EVIDENCE_STORAGE_DIRECTORY: z.string().min(1),
    B2_KEY_ID: z.string().optional(),
    B2_APPLICATION_KEY: z.string().optional(),
    B2_BUCKET_NAME: z.string().optional(),
    B2_ENDPOINT: z.string().optional(),
    ADMIN_EMAIL: z.string().min(3),
    ADMIN_PASSWORD: z.string().min(8),
    CARTO_API_KEY: z.string().min(8),
  })
  .refine(
    (values) =>
      values.EVIDENCE_STORAGE_DRIVER === "local" ||
      (values.B2_KEY_ID !== undefined &&
        values.B2_APPLICATION_KEY !== undefined &&
        values.B2_BUCKET_NAME !== undefined &&
        values.B2_ENDPOINT !== undefined),
    {
      message:
        "EVIDENCE_STORAGE_DRIVER=b2 requires B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET_NAME and B2_ENDPOINT",
    },
  );

const parsed = configurationSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "configuration"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

export const configuration = parsed.data;
