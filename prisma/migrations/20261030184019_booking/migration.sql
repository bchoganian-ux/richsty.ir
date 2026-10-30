-- CreateTable
CREATE TABLE `StylistWorkingHours` (
    `id` VARCHAR(191) NOT NULL,
    `stylistId` VARCHAR(191) NOT NULL,
    `weekday` INTEGER NOT NULL,
    `startMin` INTEGER NOT NULL,
    `endMin` INTEGER NOT NULL,

    INDEX `StylistWorkingHours_stylistId_weekday_idx`(`stylistId`, `weekday`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StylistBreak` (
    `id` VARCHAR(191) NOT NULL,
    `stylistId` VARCHAR(191) NOT NULL,
    `weekday` INTEGER NOT NULL,
    `startMin` INTEGER NOT NULL,
    `endMin` INTEGER NOT NULL,

    INDEX `StylistBreak_stylistId_weekday_idx`(`stylistId`, `weekday`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StylistTimeOff` (
    `id` VARCHAR(191) NOT NULL,
    `stylistId` VARCHAR(191) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `reason` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StylistTimeOff_stylistId_startsAt_idx`(`stylistId`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Booking` (
    `id` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `stylistId` VARCHAR(191) NOT NULL,
    `serviceId` VARCHAR(191) NULL,
    `packageId` VARCHAR(191) NULL,
    `itemName` VARCHAR(120) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `durationMin` INTEGER NOT NULL,
    `priceRials` BIGINT NOT NULL,
    `status` ENUM('PENDING_STYLIST_REVIEW', 'AWAITING_APPOINTMENT', 'REJECTED', 'IN_PROGRESS', 'RESCHEDULE_REQUESTED', 'NO_SHOW', 'CANCELLED', 'AWAITING_FINAL_CONFIRMATION', 'COMPLETED') NOT NULL,
    `paymentStatus` ENUM('UNPAID', 'PAID', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'UNPAID',
    `customerNote` VARCHAR(1000) NULL,
    `requestedStartsAt` DATETIME(3) NULL,
    `requestedEndsAt` DATETIME(3) NULL,
    `arrivedAt` DATETIME(3) NULL,
    `arrivedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Booking_stylistId_startsAt_idx`(`stylistId`, `startsAt`),
    INDEX `Booking_customerId_startsAt_idx`(`customerId`, `startsAt`),
    INDEX `Booking_status_startsAt_idx`(`status`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BookingStatusHistory` (
    `id` VARCHAR(191) NOT NULL,
    `bookingId` VARCHAR(191) NOT NULL,
    `fromStatus` ENUM('PENDING_STYLIST_REVIEW', 'AWAITING_APPOINTMENT', 'REJECTED', 'IN_PROGRESS', 'RESCHEDULE_REQUESTED', 'NO_SHOW', 'CANCELLED', 'AWAITING_FINAL_CONFIRMATION', 'COMPLETED') NULL,
    `toStatus` ENUM('PENDING_STYLIST_REVIEW', 'AWAITING_APPOINTMENT', 'REJECTED', 'IN_PROGRESS', 'RESCHEDULE_REQUESTED', 'NO_SHOW', 'CANCELLED', 'AWAITING_FINAL_CONFIRMATION', 'COMPLETED') NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `reason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BookingStatusHistory_bookingId_createdAt_idx`(`bookingId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BookingPhoto` (
    `id` VARCHAR(191) NOT NULL,
    `bookingId` VARCHAR(191) NOT NULL,
    `kind` ENUM('BEFORE', 'AFTER') NOT NULL,
    `uploadId` VARCHAR(191) NOT NULL,
    `uploadedById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BookingPhoto_bookingId_kind_idx`(`bookingId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `StylistWorkingHours` ADD CONSTRAINT `StylistWorkingHours_stylistId_fkey` FOREIGN KEY (`stylistId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StylistBreak` ADD CONSTRAINT `StylistBreak_stylistId_fkey` FOREIGN KEY (`stylistId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StylistTimeOff` ADD CONSTRAINT `StylistTimeOff_stylistId_fkey` FOREIGN KEY (`stylistId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_stylistId_fkey` FOREIGN KEY (`stylistId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_serviceId_fkey` FOREIGN KEY (`serviceId`) REFERENCES `Service`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_packageId_fkey` FOREIGN KEY (`packageId`) REFERENCES `Package`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BookingStatusHistory` ADD CONSTRAINT `BookingStatusHistory_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BookingStatusHistory` ADD CONSTRAINT `BookingStatusHistory_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BookingPhoto` ADD CONSTRAINT `BookingPhoto_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BookingPhoto` ADD CONSTRAINT `BookingPhoto_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `Upload`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BookingPhoto` ADD CONSTRAINT `BookingPhoto_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
