ALTER TYPE "public"."audit_event_type" ADD VALUE 'REPORT_APPROVED' BEFORE 'STATUS_CHANGED';--> statement-breakpoint
ALTER TYPE "public"."audit_event_type" ADD VALUE 'REPORT_REJECTED' BEFORE 'STATUS_CHANGED';--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "validation_json" jsonb;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "moderated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "moderated_by" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "moderation_reason" text;