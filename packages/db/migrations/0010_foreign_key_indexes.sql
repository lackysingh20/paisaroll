CREATE INDEX "assessments_profile_idx" ON "assessments" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "monthly_plans_assessment_idx" ON "monthly_plans" USING btree ("assessment_id");--> statement-breakpoint
CREATE INDEX "bills_statement_idx" ON "bills" USING btree ("statement_id") WHERE "bills"."statement_id" is not null;--> statement-breakpoint
CREATE INDEX "entries_goal_idx" ON "entries" USING btree ("goal_id") WHERE "entries"."goal_id" is not null;--> statement-breakpoint
CREATE INDEX "entries_goal_deposit_idx" ON "entries" USING btree ("goal_deposit_id") WHERE "entries"."goal_deposit_id" is not null;--> statement-breakpoint
CREATE INDEX "entries_bill_idx" ON "entries" USING btree ("bill_id") WHERE "entries"."bill_id" is not null;--> statement-breakpoint
CREATE INDEX "entries_statement_idx" ON "entries" USING btree ("statement_id") WHERE "entries"."statement_id" is not null;--> statement-breakpoint
CREATE INDEX "sync_events_user_idx" ON "sync_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "coin_ledger_reverses_idx" ON "coin_ledger" USING btree ("reverses_id") WHERE "coin_ledger"."reverses_id" is not null;--> statement-breakpoint
CREATE INDEX "referrals_coin_entry_idx" ON "referrals" USING btree ("coin_entry_id") WHERE "referrals"."coin_entry_id" is not null;--> statement-breakpoint
CREATE INDEX "streak_freezes_user_idx" ON "streak_freezes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "streak_freezes_coin_entry_idx" ON "streak_freezes" USING btree ("coin_entry_id");--> statement-breakpoint
CREATE INDEX "user_themes_coin_entry_idx" ON "user_themes" USING btree ("coin_entry_id") WHERE "user_themes"."coin_entry_id" is not null;