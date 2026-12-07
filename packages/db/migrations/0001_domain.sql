CREATE TYPE "public"."consent_surface" AS ENUM('app', 'web', 'admin');--> statement-breakpoint
CREATE TYPE "public"."assessment_trigger" AS ENUM('quiz_completed', 'plan_inputs_saved', 'salary_changed', 'emergency_goal_changed', 'statement_salary_applied', 'cycle_close');--> statement-breakpoint
CREATE TYPE "public"."identity" AS ENUM('rookie', 'grinder', 'strategist', 'money_master', 'high_roller');--> statement-breakpoint
CREATE TYPE "public"."plan_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."profile_source" AS ENUM('quiz', 'plan_inputs', 'tracker', 'statement');--> statement-breakpoint
CREATE TYPE "public"."balance_source" AS ENUM('setup', 'manual', 'statement');--> statement-breakpoint
CREATE TYPE "public"."bill_occurrence_status" AS ENUM('unpaid', 'paid', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."bill_source" AS ENUM('manual', 'statement');--> statement-breakpoint
CREATE TYPE "public"."bucket" AS ENUM('home_bills', 'daily_needs', 'family', 'loans_emis', 'lifestyle');--> statement-breakpoint
CREATE TYPE "public"."category" AS ENUM('food', 'eating_out', 'travel', 'shopping', 'bills', 'rent', 'family', 'emis', 'health', 'fun', 'other');--> statement-breakpoint
CREATE TYPE "public"."entry_source" AS ENUM('manual', 'voice', 'text', 'statement', 'bill', 'system');--> statement-breakpoint
CREATE TYPE "public"."entry_type" AS ENUM('expense', 'income', 'investment', 'card_bill_payment', 'salary', 'goal_deposit');--> statement-breakpoint
CREATE TYPE "public"."goal_kind" AS ENUM('emergency', 'custom');--> statement-breakpoint
CREATE TYPE "public"."goal_status" AS ENUM('active', 'achieved', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."goal_tile" AS ENUM('emergency_fund', 'new_phone', 'trip', 'bike', 'wedding', 'education', 'other');--> statement-breakpoint
CREATE TYPE "public"."income_kind" AS ENUM('bonus', 'freelance', 'gift', 'refund', 'other');--> statement-breakpoint
CREATE TYPE "public"."outdated_reason" AS ENUM('salary_not_credited', 'stale');--> statement-breakpoint
CREATE TYPE "public"."statement_status" AS ENUM('parsed', 'applied', 'failed', 'data_deleted');--> statement-breakpoint
CREATE TYPE "public"."sync_event_status" AS ENUM('applied', 'rejected', 'gone');--> statement-breakpoint
CREATE TYPE "public"."sync_op" AS ENUM('entry.create', 'entry.update', 'entry.delete', 'day.no_spend');--> statement-breakpoint
CREATE TYPE "public"."badge" AS ENUM('goal_achiever', 'streak_7', 'no_spend_hero', 'saver_10k', 'a_grade', 'squad_builder');--> statement-breakpoint
CREATE TYPE "public"."coin_entry_type" AS ENUM('earn', 'spend', 'expire', 'reverse');--> statement-breakpoint
CREATE TYPE "public"."coin_reason" AS ENUM('tracker_setup', 'first_goal', 'goal_milestone', 'goal_achieved', 'streak_week', 'no_spend_day', 'lifestyle_within_plan', 'balance_fresh', 'weekly_checkin', 'referral', 'support_adjustment', 'streak_freeze', 'wrap_theme', 'expiry', 'reversal');--> statement-breakpoint
CREATE TYPE "public"."fraud_marker_kind" AS ENUM('phone', 'install');--> statement-breakpoint
CREATE TYPE "public"."insight_surface" AS ENUM('home', 'tile');--> statement-breakpoint
CREATE TYPE "public"."moment" AS ENUM('analytics_card', 'reminders_prompt', 'reminders_prompt_retry', 'parser_prompt', 'money_type_reveal', 'first_checkin', 'freeze_intro', 'invite_prompt');--> statement-breakpoint
CREATE TYPE "public"."money_type" AS ENUM('super_saver', 'on_track_saver', 'comeback_kid', 'weekend_spender', 'payday_splurger', 'night_owl', 'early_spender', 'foodie', 'shopaholic', 'traveller', 'auto_pay_fan', 'little_by_little', 'big_ticket', 'steady_planner', 'balanced');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('push', 'sms', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('scheduled', 'sent', 'skipped', 'failed');--> statement-breakpoint
CREATE TYPE "public"."referral_attribution" AS ENUM('typed', 'install_referrer', 'link');--> statement-breakpoint
CREATE TYPE "public"."referral_status" AS ENUM('joined', 'finishing_setup', 'pending_review', 'approved', 'rewarded', 'not_eligible', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."streak_day_outcome" AS ENUM('logged', 'no_spend', 'frozen', 'missed');--> statement-breakpoint
CREATE TYPE "public"."theme_key" AS ENUM('classic', 'sunset', 'royal_night');--> statement-breakpoint
ALTER TYPE "public"."consent_type" ADD VALUE 'reminders';--> statement-breakpoint
ALTER TYPE "public"."consent_type" ADD VALUE 'analytics';--> statement-breakpoint
ALTER TYPE "public"."consent_type" ADD VALUE 'parser_improvement';--> statement-breakpoint
CREATE SEQUENCE "public"."entry_change_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"trigger" "assessment_trigger" NOT NULL,
	"identity" "identity" NOT NULL,
	"provisional" boolean NOT NULL,
	"engine_version" text NOT NULL,
	"benchmark_version" text NOT NULL,
	"result" jsonb NOT NULL,
	"internal" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "benchmark_versions" (
	"version" text PRIMARY KEY NOT NULL,
	"source_sha256" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financial_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"answers" jsonb NOT NULL,
	"source" "profile_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monthly_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"cycle_start" date NOT NULL,
	"cycle_end" date NOT NULL,
	"status" "plan_status" DEFAULT 'open' NOT NULL,
	"assessment_id" uuid NOT NULL,
	"provisional" boolean NOT NULL,
	"essentials_paise" bigint NOT NULL,
	"emergency_paise" bigint NOT NULL,
	"lifestyle_paise" bigint NOT NULL,
	"roll_paise" bigint NOT NULL,
	"investment_paise" bigint NOT NULL,
	"deficit_paise" bigint NOT NULL,
	"emergency_target_paise" bigint NOT NULL,
	"roll_cap_paise" bigint NOT NULL,
	"emergency_complete" boolean NOT NULL,
	"extra_income_paise" bigint NOT NULL,
	"roll_opening_paise" bigint NOT NULL,
	"roll_contribution_paise" bigint NOT NULL,
	"roll_spent_paise" bigint DEFAULT 0 NOT NULL,
	"roll_closing_paise" bigint,
	"roll_excess_paise" bigint DEFAULT 0 NOT NULL,
	"emergency_opening_paise" bigint NOT NULL,
	"emergency_contribution_paise" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "balance_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"amount_paise" bigint NOT NULL,
	"source" "balance_source" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bill_occurrences" (
	"bill_id" uuid NOT NULL,
	"due_date" date NOT NULL,
	"status" "bill_occurrence_status" DEFAULT 'unpaid' NOT NULL,
	"settled_at" timestamp with time zone,
	"entry_id" uuid,
	CONSTRAINT "bill_occurrences_bill_id_due_date_pk" PRIMARY KEY("bill_id","due_date")
);
--> statement-breakpoint
CREATE TABLE "bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount_paise" bigint NOT NULL,
	"due_day" smallint NOT NULL,
	"repeats_monthly" boolean DEFAULT true NOT NULL,
	"category" "category" DEFAULT 'bills' NOT NULL,
	"remind" boolean DEFAULT true NOT NULL,
	"source" "bill_source" DEFAULT 'manual' NOT NULL,
	"statement_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "category_remaps" (
	"user_id" uuid NOT NULL,
	"category" "category" NOT NULL,
	"bucket" "bucket" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "category_remaps_user_id_category_pk" PRIMARY KEY("user_id","category")
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "entry_type" NOT NULL,
	"amount_paise" bigint NOT NULL,
	"category" "category",
	"income_kind" "income_kind",
	"note" text,
	"entry_date" date NOT NULL,
	"source" "entry_source" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"occurred_at_corrected" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"change_seq" bigint DEFAULT nextval('entry_change_seq') NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"goal_id" uuid,
	"goal_deposit_id" uuid,
	"bill_id" uuid,
	"statement_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_deposits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"goal_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount_paise" bigint NOT NULL,
	"deposit_date" date NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_milestones" (
	"goal_id" uuid NOT NULL,
	"percent" smallint NOT NULL,
	"reached_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "goal_milestones_goal_id_percent_pk" PRIMARY KEY("goal_id","percent")
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "goal_kind" NOT NULL,
	"tile" "goal_tile" NOT NULL,
	"name" text NOT NULL,
	"target_paise" bigint NOT NULL,
	"opening_paise" bigint DEFAULT 0 NOT NULL,
	"target_date" date,
	"status" "goal_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"achieved_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "no_spend_days" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"occurred_at_corrected" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parser_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phrase" text NOT NULL,
	"category" "category" NOT NULL,
	"engine_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"consent_id" uuid NOT NULL,
	"bank" text,
	"period_from" date,
	"period_to" date,
	"months_covered" smallint,
	"transaction_count" integer,
	"status" "statement_status" NOT NULL,
	"failure_code" text,
	"pattern" jsonb,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone,
	"data_deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sync_events" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"op" "sync_op" NOT NULL,
	"entity_id" uuid NOT NULL,
	"status" "sync_event_status" NOT NULL,
	"reject_code" text,
	"entity_version" integer,
	"change_seq" bigint,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tracker_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"salary_day" smallint NOT NULL,
	"next_salary_day" smallint,
	"balance_base_paise" bigint NOT NULL,
	"balance_base_at" timestamp with time zone NOT NULL,
	"outdated_reason" "outdated_reason",
	"tracking_since" date NOT NULL,
	"set_up_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "coin_entry_type" NOT NULL,
	"reason" "coin_reason" NOT NULL,
	"coins" integer NOT NULL,
	"on" date NOT NULL,
	"expires_on" date,
	"ref" text,
	"award_key" text,
	"reverses_id" uuid,
	"detail" text,
	"actor" text DEFAULT 'system' NOT NULL,
	"idempotency_key" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fraud_markers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "fraud_marker_kind" NOT NULL,
	"marker_hmac" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "funnel_counters" (
	"day" date NOT NULL,
	"step" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "funnel_counters_day_step_pk" PRIMARY KEY("day","step")
);
--> statement-breakpoint
CREATE TABLE "insight_impressions" (
	"user_id" uuid NOT NULL,
	"surface" "insight_surface" NOT NULL,
	"shown_on" date NOT NULL,
	"insight" text NOT NULL,
	CONSTRAINT "insight_impressions_user_id_surface_shown_on_insight_pk" PRIMARY KEY("user_id","surface","shown_on","insight")
);
--> statement-breakpoint
CREATE TABLE "monthly_summaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"cycle_start" date NOT NULL,
	"cycle_end" date NOT NULL,
	"spent_paise" bigint NOT NULL,
	"income_paise" bigint NOT NULL,
	"saved_paise" bigint NOT NULL,
	"roll_carried_paise" bigint,
	"actuals" jsonb NOT NULL,
	"category_map" jsonb NOT NULL,
	"money_type" "money_type",
	"money_type_also" "money_type",
	"money_type_proof" jsonb,
	"report_card" jsonb,
	"days_logged" smallint NOT NULL,
	"no_spend_days" smallint NOT NULL,
	"identity_before" "identity",
	"identity_after" "identity",
	"theme" "theme_key" DEFAULT 'classic' NOT NULL,
	"late_entries_until" date NOT NULL,
	"updated_with_late_entries" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_prefs" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"daily" boolean DEFAULT true NOT NULL,
	"daily_time" time(0) DEFAULT '21:00' NOT NULL,
	"bills" boolean DEFAULT true NOT NULL,
	"salary_day" boolean DEFAULT true NOT NULL,
	"checkin" boolean DEFAULT true NOT NULL,
	"goals_levels" boolean DEFAULT true NOT NULL,
	"coins_invites" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"dedupe_key" text NOT NULL,
	"status" "notification_status" DEFAULT 'scheduled' NOT NULL,
	"scheduled_for" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"skip_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referrer_id" uuid NOT NULL,
	"friend_id" uuid NOT NULL,
	"attribution" "referral_attribution" NOT NULL,
	"status" "referral_status" DEFAULT 'joined' NOT NULL,
	"flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"coin_entry_id" uuid,
	"reviewed_by" text,
	"review_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "streak_days" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"outcome" "streak_day_outcome" NOT NULL,
	"closed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "streak_days_user_id_day_pk" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "streak_freezes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"coin_entry_id" uuid NOT NULL,
	"purchased_at" timestamp with time zone DEFAULT now() NOT NULL,
	"used_for_day" date,
	"returned_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "streaks" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"current" integer DEFAULT 0 NOT NULL,
	"best" integer DEFAULT 0 NOT NULL,
	"last_closed_day" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_badges" (
	"user_id" uuid NOT NULL,
	"badge" "badge" NOT NULL,
	"ref" text,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_badges_user_id_badge_pk" PRIMARY KEY("user_id","badge")
);
--> statement-breakpoint
CREATE TABLE "user_moments" (
	"user_id" uuid NOT NULL,
	"moment" "moment" NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_moments_user_id_moment_pk" PRIMARY KEY("user_id","moment")
);
--> statement-breakpoint
CREATE TABLE "user_themes" (
	"user_id" uuid NOT NULL,
	"theme" "theme_key" NOT NULL,
	"coin_entry_id" uuid,
	"selected" boolean DEFAULT false NOT NULL,
	"acquired_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_themes_user_id_theme_pk" PRIMARY KEY("user_id","theme")
);
--> statement-breakpoint
CREATE TABLE "weekly_checkins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"week_ending" date NOT NULL,
	"first" boolean DEFAULT false NOT NULL,
	"cards" jsonb NOT NULL,
	"available_at" timestamp with time zone NOT NULL,
	"available_until" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consents" DROP CONSTRAINT "consents_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "locale" "content_locale" DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "actor" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "surface" "consent_surface" DEFAULT 'app' NOT NULL;--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "text_sha256" "bytea";--> statement-breakpoint
ALTER TABLE "consents" ADD COLUMN "request_id" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "app_attest_key_id" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "app_attest_public_key" "bytea";--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "app_attest_counter" bigint;--> statement-breakpoint
ALTER TABLE "staff_users" ADD COLUMN "sub" text;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_profile_id_financial_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."financial_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_benchmark_version_benchmark_versions_version_fk" FOREIGN KEY ("benchmark_version") REFERENCES "public"."benchmark_versions"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_profiles" ADD CONSTRAINT "financial_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_plans" ADD CONSTRAINT "monthly_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_plans" ADD CONSTRAINT "monthly_plans_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_updates" ADD CONSTRAINT "balance_updates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_occurrences" ADD CONSTRAINT "bill_occurrences_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category_remaps" ADD CONSTRAINT "category_remaps_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_goal_deposit_id_goal_deposits_id_fk" FOREIGN KEY ("goal_deposit_id") REFERENCES "public"."goal_deposits"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_deposits" ADD CONSTRAINT "goal_deposits_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_deposits" ADD CONSTRAINT "goal_deposits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_milestones" ADD CONSTRAINT "goal_milestones_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goals" ADD CONSTRAINT "goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "no_spend_days" ADD CONSTRAINT "no_spend_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_consent_id_consents_id_fk" FOREIGN KEY ("consent_id") REFERENCES "public"."consents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_events" ADD CONSTRAINT "sync_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_profiles" ADD CONSTRAINT "tracker_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD CONSTRAINT "coin_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD CONSTRAINT "coin_ledger_reverses_id_coin_ledger_id_fk" FOREIGN KEY ("reverses_id") REFERENCES "public"."coin_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "insight_impressions" ADD CONSTRAINT "insight_impressions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monthly_summaries" ADD CONSTRAINT "monthly_summaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_prefs" ADD CONSTRAINT "notification_prefs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_users_id_fk" FOREIGN KEY ("referrer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_friend_id_users_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_coin_entry_id_coin_ledger_id_fk" FOREIGN KEY ("coin_entry_id") REFERENCES "public"."coin_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_days" ADD CONSTRAINT "streak_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_freezes" ADD CONSTRAINT "streak_freezes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_freezes" ADD CONSTRAINT "streak_freezes_coin_entry_id_coin_ledger_id_fk" FOREIGN KEY ("coin_entry_id") REFERENCES "public"."coin_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streaks" ADD CONSTRAINT "streaks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_moments" ADD CONSTRAINT "user_moments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_themes" ADD CONSTRAINT "user_themes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_themes" ADD CONSTRAINT "user_themes_coin_entry_id_coin_ledger_id_fk" FOREIGN KEY ("coin_entry_id") REFERENCES "public"."coin_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_checkins" ADD CONSTRAINT "weekly_checkins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assessments_user_created_idx" ON "assessments" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "financial_profiles_user_version_key" ON "financial_profiles" USING btree ("user_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "monthly_plans_user_cycle_key" ON "monthly_plans" USING btree ("user_id","cycle_start");--> statement-breakpoint
CREATE INDEX "monthly_plans_open_idx" ON "monthly_plans" USING btree ("cycle_end") WHERE "monthly_plans"."status" = 'open';--> statement-breakpoint
CREATE INDEX "balance_updates_user_at_idx" ON "balance_updates" USING btree ("user_id","at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "bill_occurrences_due_idx" ON "bill_occurrences" USING btree ("due_date","status");--> statement-breakpoint
CREATE INDEX "bills_user_idx" ON "bills" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "entries_change_seq_key" ON "entries" USING btree ("change_seq");--> statement-breakpoint
CREATE INDEX "entries_user_change_seq_idx" ON "entries" USING btree ("user_id","change_seq");--> statement-breakpoint
CREATE INDEX "entries_user_entry_date_idx" ON "entries" USING btree ("user_id","entry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "goal_deposits_user_idempotency_key" ON "goal_deposits" USING btree ("user_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "goal_deposits_goal_idx" ON "goal_deposits" USING btree ("goal_id");--> statement-breakpoint
CREATE INDEX "goals_user_idx" ON "goals" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "goals_one_emergency_per_user_key" ON "goals" USING btree ("user_id") WHERE "goals"."kind" = 'emergency' and "goals"."status" <> 'deleted';--> statement-breakpoint
CREATE UNIQUE INDEX "no_spend_days_user_day_key" ON "no_spend_days" USING btree ("user_id","day");--> statement-breakpoint
CREATE INDEX "statements_user_idx" ON "statements" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sync_events_received_idx" ON "sync_events" USING btree ("received_at");--> statement-breakpoint
CREATE INDEX "coin_ledger_user_created_idx" ON "coin_ledger" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "coin_ledger_user_award_key" ON "coin_ledger" USING btree ("user_id","award_key") WHERE "coin_ledger"."award_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "coin_ledger_user_idempotency_key" ON "coin_ledger" USING btree ("user_id","idempotency_key") WHERE "coin_ledger"."idempotency_key" is not null;--> statement-breakpoint
CREATE INDEX "fraud_markers_lookup_idx" ON "fraud_markers" USING btree ("kind","marker_hmac");--> statement-breakpoint
CREATE INDEX "fraud_markers_expiry_idx" ON "fraud_markers" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "monthly_summaries_user_cycle_key" ON "monthly_summaries" USING btree ("user_id","cycle_start");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_user_dedupe_key" ON "notifications" USING btree ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_due_idx" ON "notifications" USING btree ("status","scheduled_for");--> statement-breakpoint
CREATE UNIQUE INDEX "referrals_friend_key" ON "referrals" USING btree ("friend_id");--> statement-breakpoint
CREATE INDEX "referrals_referrer_idx" ON "referrals" USING btree ("referrer_id");--> statement-breakpoint
CREATE INDEX "streak_freezes_held_idx" ON "streak_freezes" USING btree ("user_id") WHERE "streak_freezes"."used_for_day" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "user_themes_one_selected_key" ON "user_themes" USING btree ("user_id") WHERE "user_themes"."selected";--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_checkins_user_week_key" ON "weekly_checkins" USING btree ("user_id","week_ending");--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "staff_users_sub_key" ON "staff_users" USING btree ("sub");