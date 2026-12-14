CREATE TYPE "public"."content_status" AS ENUM('draft', 'published', 'retired');--> statement-breakpoint
ALTER TYPE "public"."content_kind" ADD VALUE 'template';--> statement-breakpoint
ALTER TYPE "public"."content_kind" ADD VALUE 'system_gate';--> statement-breakpoint
ALTER TABLE "content" ADD COLUMN "status" "content_status" DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "content" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "content" ADD COLUMN "published_by" text;--> statement-breakpoint
ALTER TABLE "content" ADD COLUMN "legal_signoff_on" date;