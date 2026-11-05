-- CreateTable
CREATE TABLE `StylistApplication` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(11) NOT NULL,
    `specialties` JSON NOT NULL,
    `yearsExperience` INTEGER NOT NULL,
    `description` TEXT NOT NULL,
    `status` ENUM('NEW', 'REVIEWING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'NEW',
    `internalNote` VARCHAR(1000) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdUserId` VARCHAR(191) NULL,
    `ipHash` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `StylistApplication_createdUserId_key`(`createdUserId`),
    INDEX `StylistApplication_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `StylistApplication_phone_idx`(`phone`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StylistApplicationPhoto` (
    `id` VARCHAR(191) NOT NULL,
    `applicationId` VARCHAR(191) NOT NULL,
    `uploadId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StylistApplicationPhoto_applicationId_idx`(`applicationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `StylistApplication` ADD CONSTRAINT `StylistApplication_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StylistApplication` ADD CONSTRAINT `StylistApplication_createdUserId_fkey` FOREIGN KEY (`createdUserId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StylistApplicationPhoto` ADD CONSTRAINT `StylistApplicationPhoto_applicationId_fkey` FOREIGN KEY (`applicationId`) REFERENCES `StylistApplication`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StylistApplicationPhoto` ADD CONSTRAINT `StylistApplicationPhoto_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `Upload`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
