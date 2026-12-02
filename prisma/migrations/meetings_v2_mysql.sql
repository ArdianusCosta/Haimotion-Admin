-- HAI Motion Meetings v2 MySQL Schema Migration
-- Safe to run on existing MySQL database (non-destructive).
-- Alternatively run: node scripts/prepare-prisma.js db push

ALTER TABLE `meetings`
  MODIFY COLUMN `meeting_code` VARCHAR(64) NULL,
  MODIFY COLUMN `join_policy` VARCHAR(50) NOT NULL DEFAULT 'ANYONE_WITH_LINK',
  ADD COLUMN IF NOT EXISTS `agenda` TEXT NULL AFTER `description`,
  ADD COLUMN IF NOT EXISTS `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta' AFTER `duration`,
  ADD COLUMN IF NOT EXISTS `passcode_hash` VARCHAR(255) NULL AFTER `passcode`,
  ADD COLUMN IF NOT EXISTS `allow_guests` TINYINT(1) NOT NULL DEFAULT 1 AFTER `passcode_hash`,
  ADD COLUMN IF NOT EXISTS `allow_screen_sharing` TINYINT(1) NOT NULL DEFAULT 1 AFTER `allow_guests`,
  ADD COLUMN IF NOT EXISTS `allow_chat` TINYINT(1) NOT NULL DEFAULT 1 AFTER `allow_screen_sharing`,
  ADD COLUMN IF NOT EXISTS `allow_camera` TINYINT(1) NOT NULL DEFAULT 1 AFTER `allow_chat`,
  ADD COLUMN IF NOT EXISTS `allow_microphone` TINYINT(1) NOT NULL DEFAULT 1 AFTER `allow_camera`,
  ADD COLUMN IF NOT EXISTS `is_locked` TINYINT(1) NOT NULL DEFAULT 0 AFTER `allow_microphone`,
  ADD COLUMN IF NOT EXISTS `started_at` DATETIME(3) NULL AFTER `is_locked`,
  ADD COLUMN IF NOT EXISTS `ended_at` DATETIME(3) NULL AFTER `started_at`;

CREATE INDEX `meetings_status_idx` ON `meetings`(`status`);
CREATE INDEX `meetings_date_idx` ON `meetings`(`date`);

ALTER TABLE `meeting_participants`
  ADD COLUMN IF NOT EXISTS `participant_type` VARCHAR(20) NOT NULL DEFAULT 'INTERNAL' AFTER `guest_email`,
  ADD COLUMN IF NOT EXISTS `is_hand_raised` TINYINT(1) NOT NULL DEFAULT 0 AFTER `status`,
  ADD COLUMN IF NOT EXISTS `is_muted` TINYINT(1) NOT NULL DEFAULT 0 AFTER `is_hand_raised`,
  ADD COLUMN IF NOT EXISTS `session_token_hash` VARCHAR(255) NULL AFTER `is_muted`;

CREATE INDEX `meeting_participants_status_idx` ON `meeting_participants`(`status`);

CREATE TABLE IF NOT EXISTS `meeting_invitations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `meeting_id` INT NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `name` VARCHAR(255) NULL,
  `invitation_token_hash` VARCHAR(255) NOT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'PENDING',
  `expires_at` DATETIME(3) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `meeting_invitations_invitation_token_hash_key` (`invitation_token_hash`),
  UNIQUE INDEX `meeting_invitations_meeting_id_email_key` (`meeting_id`, `email`),
  INDEX `meeting_invitations_meeting_id_idx` (`meeting_id`),
  INDEX `meeting_invitations_email_idx` (`email`),
  CONSTRAINT `meeting_invitations_meeting_id_fkey` FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `meeting_sessions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `meeting_id` INT NOT NULL,
  `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `ended_at` DATETIME(3) NULL,
  `participant_count` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `meeting_sessions_meeting_id_idx` (`meeting_id`),
  CONSTRAINT `meeting_sessions_meeting_id_fkey` FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `meeting_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `meeting_id` INT NOT NULL,
  `sender_id` INT NULL,
  `participant_id` INT NULL,
  `sender_name` VARCHAR(255) NOT NULL,
  `sender_type` VARCHAR(20) NOT NULL DEFAULT 'INTERNAL',
  `message` TEXT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `meeting_messages_meeting_id_created_at_idx` (`meeting_id`, `created_at`),
  CONSTRAINT `meeting_messages_meeting_id_fkey` FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `meeting_recordings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `meeting_id` INT NOT NULL,
  `storage_url` VARCHAR(1024) NULL,
  `duration` INT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'PENDING',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  INDEX `meeting_recordings_meeting_id_idx` (`meeting_id`),
  CONSTRAINT `meeting_recordings_meeting_id_fkey` FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
