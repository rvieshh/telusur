import path from "node:path";

import { z } from "zod";

const configurationSchema = z
  .object({
    DATABASE_URL: z.string().min(1),
    /*
     * Jalur berkas sertifikat CA untuk koneksi basis data terkelola (mis. Supabase).
     * Kalau diisi, klien memverifikasi sertifikat server dengan CA itu. Kalau
     * kosong, perilaku lama untuk Postgres lokal tidak berubah.
     */
    DATABASE_CA_CERT: z.string().min(1).optional(),
    PUBLIC_BASE_URL: z.string().min(1),
    DEVICE_TOKEN_SECRET: z.string().min(16),
    /* Hanya "local" yang ada: foto bukti disimpan di VPS, bukan object storage. */
    EVIDENCE_STORAGE_DRIVER: z.enum(["local"]),
    /* Wajib ABSOLUT dan di luar repo: direktori di dalam repo bisa hilang saat
       aplikasi dibangun ulang atau dipasang ulang. */
    EVIDENCE_STORAGE_DIRECTORY: z.string().min(1).refine((nilai) => path.isAbsolute(nilai), {
      message: "EVIDENCE_STORAGE_DIRECTORY harus jalur absolut, mis. /var/lib/telusur/evidence",
    }),
    /* Batas unggahan. Angka awal untuk prototipe lomba, semuanya bisa disetel. */
    EVIDENCE_MAX_BYTES: z.coerce.number().int().positive().default(5_242_880),
    EVIDENCE_MAX_PIXELS: z.coerce.number().int().positive().default(36_000_000),
    EVIDENCE_MAX_PER_REPORT: z.coerce.number().int().positive().default(3),
    EVIDENCE_GRACE_HOURS: z.coerce.number().int().nonnegative().default(24),
    ADMIN_EMAIL: z.string().min(3),
    ADMIN_PASSWORD: z.string().min(8),
    CARTO_API_KEY: z.string().min(8),
  });

const parsed = configurationSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "configuration"}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

export const configuration = parsed.data;
