ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "origin" text DEFAULT 'SIMULASI' NOT NULL;

--> statement-breakpoint
/*
 * Batasan nilai ditulis tangan: angka yang masuk akal adalah aturan produk, bukan
 * bentuk tabel. Tanpa ini satu bug di jalur tulis bisa menyimpan progres 140%
 * atau jarak negatif, dan mesin pemantauan akan menghitung angka publik dari
 * nilai yang tidak mungkin.
 *
 * Semua pernyataan idempoten (DROP IF EXISTS lalu ADD): migrasi ini pernah
 * terputus di tengah karena migrator menjalankan berkas per pernyataan, jadi
 * menjalankannya ulang tidak boleh gagal karena "sudah ada".
 */

--> statement-breakpoint
ALTER TABLE "reports" DROP CONSTRAINT IF EXISTS "reports_claimed_progress_range";

--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_claimed_progress_range" CHECK ("claimed_progress" BETWEEN 0 AND 100);

--> statement-breakpoint
ALTER TABLE "reports" DROP CONSTRAINT IF EXISTS "reports_distance_non_negative";

--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_distance_non_negative" CHECK ("distance_meters" IS NULL OR "distance_meters" >= 0);

--> statement-breakpoint
ALTER TABLE "reports" DROP CONSTRAINT IF EXISTS "reports_evidence_weight_positive";

--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_evidence_weight_positive" CHECK ("evidence_weight" >= 0);

--> statement-breakpoint
ALTER TABLE "reports" DROP CONSTRAINT IF EXISTS "reports_origin_known";

--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_origin_known" CHECK ("origin" IN ('SIMULASI', 'DEMO_SUBMISSION'));

--> statement-breakpoint
ALTER TABLE "report_photos" DROP CONSTRAINT IF EXISTS "report_photos_byte_size_positive";

--> statement-breakpoint
ALTER TABLE "report_photos" ADD CONSTRAINT "report_photos_byte_size_positive" CHECK ("byte_size" > 0);

--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT IF EXISTS "projects_official_progress_range";

--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_official_progress_range" CHECK ("official_progress" BETWEEN 0 AND 100);
