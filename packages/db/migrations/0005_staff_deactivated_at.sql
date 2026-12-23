ALTER TABLE "staff_users" ADD COLUMN "deactivated_at" timestamp with time zone;--> statement-breakpoint
-- Staff switched off before this column existed: their leaving date is unknown, so the 3-year
-- retention period (retention.md §3.1) starts now.
UPDATE "staff_users" SET "deactivated_at" = now() WHERE "active" = false;
