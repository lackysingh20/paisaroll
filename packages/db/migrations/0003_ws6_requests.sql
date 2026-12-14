ALTER TABLE "goal_deposits" ADD COLUMN "level_change" jsonb;--> statement-breakpoint
ALTER TABLE "statements" ADD COLUMN "file_deleted_at" timestamp with time zone;