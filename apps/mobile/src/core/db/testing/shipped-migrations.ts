/**
 * Test-only: every migration as phones have run it, copied when it was released. Never edit one: a
 * phone that ran it doesn't run it again. A new migration in drizzle/ gets its own line here.
 */
export const SHIPPED = [
  {
    tag: '0000_freezing_kronos',
    when: 1796998554481,
    sql: "CREATE TABLE `entries` (\n\t`id` text PRIMARY KEY NOT NULL,\n\t`type` text NOT NULL,\n\t`amount_paise` integer NOT NULL,\n\t`category` text,\n\t`income_kind` text,\n\t`note` text,\n\t`entry_date` text NOT NULL,\n\t`source` text NOT NULL,\n\t`occurred_at` integer NOT NULL,\n\t`server_version` integer,\n\t`change_seq` integer,\n\t`deleted` integer DEFAULT false NOT NULL,\n\t`sync_state` text NOT NULL,\n\t`reject_code` text\n);\n--> statement-breakpoint\nCREATE INDEX `entries_entry_date` ON `entries` (`entry_date`);--> statement-breakpoint\nCREATE TABLE `outbox` (\n\t`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,\n\t`event_id` text NOT NULL,\n\t`entity_id` text NOT NULL,\n\t`op` text NOT NULL,\n\t`base_version` integer,\n\t`payload` text,\n\t`occurred_at` integer NOT NULL,\n\t`status` text DEFAULT 'queued' NOT NULL,\n\t`attempts` integer DEFAULT 0 NOT NULL,\n\t`next_attempt_at` integer,\n\t`last_error` text,\n\t`acked_at` integer\n);\n--> statement-breakpoint\nCREATE UNIQUE INDEX `outbox_event_id_unique` ON `outbox` (`event_id`);--> statement-breakpoint\nCREATE INDEX `outbox_status_seq` ON `outbox` (`status`,`seq`);--> statement-breakpoint\nCREATE INDEX `outbox_entity` ON `outbox` (`entity_id`);--> statement-breakpoint\nCREATE TABLE `snapshots` (\n\t`key` text PRIMARY KEY NOT NULL,\n\t`value` text NOT NULL,\n\t`fetched_at` integer NOT NULL\n);\n--> statement-breakpoint\nCREATE TABLE `sync_meta` (\n\t`id` integer PRIMARY KEY NOT NULL,\n\t`user_id` text NOT NULL,\n\t`pull_cursor` text,\n\t`sync_epoch` integer,\n\t`last_push_ok_at` integer,\n\t`last_pull_ok_at` integer\n);\n",
  },
];
