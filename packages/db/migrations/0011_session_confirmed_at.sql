ALTER TABLE "sessions" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
-- Tokens given out before this column are taken as received, so the wider retry never covers them.
UPDATE "sessions" SET "confirmed_at" = "created_at";
