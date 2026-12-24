DROP INDEX "consents_user_type_created_idx";--> statement-breakpoint
DROP INDEX "otp_requests_phone_created_idx";--> statement-breakpoint
DROP INDEX "assessments_user_created_idx";--> statement-breakpoint
DROP INDEX "balance_updates_user_at_idx";--> statement-breakpoint
DROP INDEX "coin_ledger_user_created_idx";--> statement-breakpoint
CREATE INDEX "consents_user_type_created_idx" ON "consents" USING btree ("user_id","type","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "otp_requests_phone_created_idx" ON "otp_requests" USING btree ("phone_hmac","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "assessments_user_created_idx" ON "assessments" USING btree ("user_id","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "balance_updates_user_at_idx" ON "balance_updates" USING btree ("user_id","at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "coin_ledger_user_created_idx" ON "coin_ledger" USING btree ("user_id","created_at" DESC NULLS FIRST);