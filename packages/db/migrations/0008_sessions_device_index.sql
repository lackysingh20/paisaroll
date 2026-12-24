CREATE INDEX "sessions_device_idx" ON "sessions" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "statements_consent_idx" ON "statements" USING btree ("consent_id");