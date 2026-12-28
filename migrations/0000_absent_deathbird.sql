CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`entity` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `audit_owner_idx` ON `audit_events` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`reference` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`quote_id` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`itinerary` text NOT NULL,
	`flight` text NOT NULL,
	`base_pence` integer NOT NULL,
	`total_pence` integer NOT NULL,
	`status` text DEFAULT 'reserved_test' NOT NULL,
	`seat` text NOT NULL,
	`meal` text NOT NULL,
	`baggage` integer NOT NULL,
	`assistance` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`quote_id`) REFERENCES `quotes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `booking_owner_idempotency_idx` ON `bookings` (`owner_id`,`idempotency_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `booking_quote_idx` ON `bookings` (`quote_id`);--> statement-breakpoint
CREATE INDEX `booking_owner_idx` ON `bookings` (`owner_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `members` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`member_number` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `members_member_number_unique` ON `members` (`member_number`);--> statement-breakpoint
CREATE TABLE `quotes` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`itinerary` text NOT NULL,
	`flight` text NOT NULL,
	`amount_pence` integer NOT NULL,
	`currency` text DEFAULT 'GBP' NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `quote_owner_expiry_idx` ON `quotes` (`owner_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `support_cases` (
	`reference` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`booking_ref` text,
	`topic` text NOT NULL,
	`category` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `case_owner_idx` ON `support_cases` (`owner_id`,`created_at`);