-- AlterTable
ALTER TABLE `Service` ADD COLUMN `icon` VARCHAR(32) NULL,
    MODIFY `priceRials` BIGINT NULL,
    MODIFY `durationMin` INTEGER NULL;
