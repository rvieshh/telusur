CREATE TYPE "public"."audit_event_type" AS ENUM('PROJECT_CREATED', 'SOURCE_UPDATED', 'REPORT_SUBMITTED', 'REPORT_HIDDEN', 'REPORT_RESTORED', 'STATUS_CHANGED');--> statement-breakpoint
CREATE TYPE "public"."evidence_class" AS ENUM('LAYAK', 'PERLU_TINJAUAN', 'LEMAH');--> statement-breakpoint
CREATE TYPE "public"."monitoring_status" AS ENUM('MENUNGGU_VERIFIKASI', 'WAJAR', 'WASPADA', 'ANOMALI');--> statement-breakpoint
CREATE TYPE "public"."project_category" AS ENUM('JALAN', 'DRAINASE', 'SEKOLAH', 'DANA_DESA');--> statement-breakpoint
CREATE TYPE "public"."source_verification_status" AS ENUM('SIMULASI', 'TERVERIFIKASI', 'BELUM_TERVERIFIKASI');--> statement-breakpoint
CREATE TABLE "monitoring_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"official_progress" smallint NOT NULL,
	"expected_progress" smallint NOT NULL,
	"community_progress" double precision,
	"progress_gap" double precision,
	"status" "monitoring_status" NOT NULL,
	"eligible_report_count" integer NOT NULL,
	"eligible_device_count" integer NOT NULL,
	"flags" text[] NOT NULL,
	"explanation" text NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"source_name" text NOT NULL,
	"source_url" text NOT NULL,
	"published_at" timestamp with time zone,
	"last_verified_at" timestamp with time zone NOT NULL,
	"verification_status" "source_verification_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category" "project_category" NOT NULL,
	"kecamatan" text NOT NULL,
	"desa" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"budget_allocation" bigint NOT NULL,
	"payment_realization" bigint NOT NULL,
	"contractor" text NOT NULL,
	"funding_source" text NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"official_progress" smallint NOT NULL,
	"description" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_official_progress_range" CHECK ("projects"."official_progress" between 0 and 100),
	CONSTRAINT "projects_budget_positive" CHECK ("projects"."budget_allocation" > 0),
	CONSTRAINT "projects_realization_within_budget" CHECK ("projects"."payment_realization" between 0 and "projects"."budget_allocation"),
	CONSTRAINT "projects_end_after_start" CHECK ("projects"."end_date" > "projects"."start_date")
);
--> statement-breakpoint
CREATE TABLE "report_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256_hash" text NOT NULL,
	"perceptual_hash" text NOT NULL,
	"metadata_json" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"claimed_progress" smallint NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"distance_meters" double precision,
	"taken_at" timestamp with time zone,
	"note" text,
	"is_anonymous" boolean DEFAULT false NOT NULL,
	"pseudonym" text,
	"evidence_class" "evidence_class" NOT NULL,
	"evidence_weight" double precision NOT NULL,
	"duplicate_of_report_id" uuid,
	"device_token_hash" text NOT NULL,
	"is_publicly_visible" boolean DEFAULT true NOT NULL,
	"moderation_note" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_claimed_progress_range" CHECK ("reports"."claimed_progress" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "status_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequence" bigint NOT NULL,
	"project_id" uuid NOT NULL,
	"event_type" "audit_event_type" NOT NULL,
	"payload" jsonb NOT NULL,
	"previous_hash" text NOT NULL,
	"entry_hash" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "monitoring_snapshots" ADD CONSTRAINT "monitoring_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_sources" ADD CONSTRAINT "project_sources_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_photos" ADD CONSTRAINT "report_photos_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_log" ADD CONSTRAINT "status_log_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "monitoring_snapshots_project_index" ON "monitoring_snapshots" USING btree ("project_id","computed_at");--> statement-breakpoint
CREATE INDEX "project_sources_project_index" ON "project_sources" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_slug_key" ON "projects" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "projects_kecamatan_index" ON "projects" USING btree ("kecamatan");--> statement-breakpoint
CREATE INDEX "projects_category_index" ON "projects" USING btree ("category");--> statement-breakpoint
CREATE INDEX "report_photos_report_index" ON "report_photos" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "report_photos_sha256_index" ON "report_photos" USING btree ("sha256_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "report_photos_storage_key_key" ON "report_photos" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "reports_project_index" ON "reports" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "reports_project_device_index" ON "reports" USING btree ("project_id","device_token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "status_log_project_sequence_key" ON "status_log" USING btree ("project_id","sequence");--> statement-breakpoint
CREATE INDEX "status_log_project_index" ON "status_log" USING btree ("project_id","sequence");