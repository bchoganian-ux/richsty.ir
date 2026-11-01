-- CreateTable
CREATE TABLE `StylistRecurringBlock` (
    `id` VARCHAR(191) NOT NULL,
    `stylistId` VARCHAR(191) NOT NULL,
    `kind` ENUM('DAILY', 'WEEKLY', 'MONTHLY_DAY', 'MONTHLY_WEEKDAY') NOT NULL,
    `startMin` INTEGER NOT NULL,
    `endMin` INTEGER NOT NULL,
    `weekdays` INTEGER NOT NULL DEFAULT 0,
    `monthDay` INTEGER NULL,
    `monthWeek` INTEGER NULL,
    `monthWeekday` INTEGER NULL,
    `startDate` CHAR(10) NULL,
    `endDate` CHAR(10) NULL,
    `note` VARCHAR(200) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StylistRecurringBlock_stylistId_idx`(`stylistId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `StylistRecurringBlock` ADD CONSTRAINT `StylistRecurringBlock_stylistId_fkey` FOREIGN KEY (`stylistId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
