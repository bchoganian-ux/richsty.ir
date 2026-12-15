-- AlterTable
ALTER TABLE `booking` ADD COLUMN `salonId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `financesetting` ADD COLUMN `enablePlatformCommission` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `enableSubscriptions` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `platformCommissionPercent` INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE `ledgertransaction` MODIFY `type` ENUM('PAYMENT', 'MANUAL_PAYMENT', 'SETTLEMENT', 'SUBSCRIPTION_PAYMENT', 'PAYOUT', 'REFUND', 'ADJUSTMENT', 'REVERSAL') NOT NULL;

-- AlterTable
ALTER TABLE `portfolioentry` ADD COLUMN `gender` ENUM('MEN', 'WOMEN') NULL,
    ADD COLUMN `salonId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `service` ADD COLUMN `salonId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `servicecategory` ADD COLUMN `gender` ENUM('MEN', 'WOMEN') NULL;

-- AlterTable
ALTER TABLE `teammember` ADD COLUMN `salonId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `user` ADD COLUMN `lineTitle` VARCHAR(100) NULL,
    ADD COLUMN `salonId` VARCHAR(191) NULL,
    MODIFY `role` ENUM('SUPER_ADMIN', 'SALON_OWNER', 'STYLIST', 'CUSTOMER') NOT NULL DEFAULT 'CUSTOMER';

-- AlterTable
ALTER TABLE `wallet` MODIFY `type` ENUM('CUSTOMER', 'STYLIST', 'SALON_OWNER', 'SALON_REVENUE', 'PLATFORM_REVENUE', 'GATEWAY_CLEARING', 'CASH_CLEARING', 'PAYOUT_CLEARING', 'REFUND_CLEARING', 'ADJUSTMENTS') NOT NULL;

-- CreateTable
CREATE TABLE `Salon` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `gender` ENUM('MEN', 'WOMEN') NOT NULL,
    `status` ENUM('PENDING', 'ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    `city` VARCHAR(60) NOT NULL DEFAULT 'مشهد',
    `neighborhood` VARCHAR(100) NULL,
    `address` VARCHAR(300) NULL,
    `phone` VARCHAR(15) NULL,
    `description` TEXT NULL,
    `workingHours` JSON NULL,
    `logoUploadId` VARCHAR(191) NULL,
    `coverUploadId` VARCHAR(191) NULL,
    `ownerId` VARCHAR(191) NOT NULL,
    `platformCommissionPercent` INTEGER NULL,
    `defaultStylistCommissionPercent` INTEGER NOT NULL DEFAULT 30,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Salon_slug_key`(`slug`),
    UNIQUE INDEX `Salon_ownerId_key`(`ownerId`),
    INDEX `Salon_gender_status_idx`(`gender`, `status`),
    INDEX `Salon_status_isFeatured_idx`(`status`, `isFeatured`),
    INDEX `Salon_neighborhood_idx`(`neighborhood`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SubscriptionPlan` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `interval` ENUM('WEEKLY', 'MONTHLY', 'YEARLY') NOT NULL,
    `durationDays` INTEGER NOT NULL,
    `priceRials` BIGINT NOT NULL,
    `maxStylists` INTEGER NULL,
    `description` TEXT NULL,
    `features` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SubscriptionPlan_slug_key`(`slug`),
    INDEX `SubscriptionPlan_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SalonSubscription` (
    `id` VARCHAR(191) NOT NULL,
    `salonId` VARCHAR(191) NOT NULL,
    `planId` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'EXPIRED', 'CANCELLED', 'PENDING_PAYMENT') NOT NULL DEFAULT 'ACTIVE',
    `priceRials` BIGINT NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `paymentNote` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SalonSubscription_salonId_status_endsAt_idx`(`salonId`, `status`, `endsAt`),
    INDEX `SalonSubscription_planId_idx`(`planId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Booking_salonId_startsAt_idx` ON `Booking`(`salonId`, `startsAt`);

-- CreateIndex
CREATE INDEX `Service_salonId_idx` ON `Service`(`salonId`);

-- CreateIndex
CREATE INDEX `TeamMember_salonId_idx` ON `TeamMember`(`salonId`);

-- CreateIndex
CREATE INDEX `User_salonId_idx` ON `User`(`salonId`);

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_salonId_fkey` FOREIGN KEY (`salonId`) REFERENCES `Salon`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeamMember` ADD CONSTRAINT `TeamMember_salonId_fkey` FOREIGN KEY (`salonId`) REFERENCES `Salon`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Service` ADD CONSTRAINT `Service_salonId_fkey` FOREIGN KEY (`salonId`) REFERENCES `Salon`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_salonId_fkey` FOREIGN KEY (`salonId`) REFERENCES `Salon`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PortfolioEntry` ADD CONSTRAINT `PortfolioEntry_salonId_fkey` FOREIGN KEY (`salonId`) REFERENCES `Salon`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Salon` ADD CONSTRAINT `Salon_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Salon` ADD CONSTRAINT `Salon_logoUploadId_fkey` FOREIGN KEY (`logoUploadId`) REFERENCES `Upload`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Salon` ADD CONSTRAINT `Salon_coverUploadId_fkey` FOREIGN KEY (`coverUploadId`) REFERENCES `Upload`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SalonSubscription` ADD CONSTRAINT `SalonSubscription_salonId_fkey` FOREIGN KEY (`salonId`) REFERENCES `Salon`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SalonSubscription` ADD CONSTRAINT `SalonSubscription_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `SubscriptionPlan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
