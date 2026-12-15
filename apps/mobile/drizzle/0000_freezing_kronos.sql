CREATE TABLE `entries` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`amount_paise` integer NOT NULL,
	`category` text,
	`income_kind` text,
	`note` text,
	`entry_date` text NOT NULL,
	`source` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`server_version` integer,
	`change_seq` integer,
	`deleted` integer DEFAULT false NOT NULL,
	`sync_state` text NOT NULL,
	`reject_code` text
);
--> statement-breakpoint
CREATE INDEX `entries_entry_date` ON `entries` (`entry_date`);--> statement-breakpoint
CREATE TABLE `outbox` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`event_id` text NOT NULL,
	`entity_id` text NOT NULL,
	`op` text NOT NULL,
	`base_version` integer,
	`payload` text,
	`occurred_at` integer NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer,
	`last_error` text,
	`acked_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_event_id_unique` ON `outbox` (`event_id`);--> statement-breakpoint
CREATE INDEX `outbox_status_seq` ON `outbox` (`status`,`seq`);--> statement-breakpoint
CREATE INDEX `outbox_entity` ON `outbox` (`entity_id`);--> statement-breakpoint
CREATE TABLE `snapshots` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_meta` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`pull_cursor` text,
	`sync_epoch` integer,
	`last_push_ok_at` integer,
	`last_pull_ok_at` integer
);
