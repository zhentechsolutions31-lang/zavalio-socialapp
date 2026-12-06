-- AlterTable
ALTER TABLE `Notification`
  MODIFY COLUMN `type` ENUM('POST_LIKE', 'COMMENT', 'COMMENT_LIKE', 'COMMENT_REPLY', 'FOLLOW', 'FOLLOW_REQUEST', 'MENTION', 'TAG', 'MISSED_CALL', 'STORY_REPLY', 'NEW_MESSAGE') NOT NULL,
  ADD COLUMN `conversationId` VARCHAR(191) NULL,
  ADD COLUMN `messageId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `Notification_recipientId_conversationId_createdAt_idx`
ON `Notification`(`recipientId`, `conversationId`, `createdAt`);
