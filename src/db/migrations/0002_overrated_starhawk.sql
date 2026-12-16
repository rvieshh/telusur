CREATE TYPE "public"."report_review_status" AS ENUM('MENUNGGU_TINJAUAN', 'DISETUJUI', 'DITOLAK');--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "review_status" "report_review_status" DEFAULT 'MENUNGGU_TINJAUAN' NOT NULL;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "public_ref" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "location_accuracy_meters" double precision;--> statement-breakpoint
CREATE UNIQUE INDEX "reports_public_ref_key" ON "reports" USING btree ("public_ref");--> statement-breakpoint
-- Baris yang SUDAH ADA adalah data simulasi yang sudah tayang dan sudah masuk
-- hasil pemantauan yang disetujui. Ditandai disetujui supaya migrasi ini tidak
-- mengubah hasil pemantauan apa pun. Laporan warga baru tidak tersentuh di sini:
-- mereka masuk lewat aplikasi dengan MENUNGGU_TINJAUAN.
UPDATE "reports" SET "review_status" = 'DISETUJUI' WHERE "review_status" = 'MENUNGGU_TINJAUAN';--> statement-breakpoint
-- Rujukan publik pendek untuk baris lama, supaya setiap baris punya satu.
UPDATE "reports" SET "public_ref" = substr(md5("id"::text), 1, 8) WHERE "public_ref" IS NULL;
