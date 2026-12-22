CREATE TABLE `users` (
	`id` text(36) PRIMARY KEY NOT NULL,
	`email` text(254) NOT NULL,
	`password_hash` text(255) NOT NULL,
	`roles` text(100) NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_idx` ON `users` (`email`);