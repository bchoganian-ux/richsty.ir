-- CreateIndex
CREATE INDEX `Booking_startsAt_idx` ON `Booking`(`startsAt`);

-- CreateIndex
CREATE INDEX `Order_createdAt_idx` ON `Order`(`createdAt`);

-- CreateIndex
CREATE INDEX `Payment_status_verifiedAt_idx` ON `Payment`(`status`, `verifiedAt`);

-- CreateIndex
CREATE INDEX `Settlement_status_idx` ON `Settlement`(`status`);

-- CreateIndex
CREATE INDEX `Ticket_createdAt_idx` ON `Ticket`(`createdAt`);

-- CreateIndex
CREATE INDEX `Ticket_status_createdAt_idx` ON `Ticket`(`status`, `createdAt`);
