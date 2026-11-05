/** Every app table, wiped before each unit test and before the e2e run (test DB only). */
export const ALL_TABLES = ["StylistApplicationPhoto", "StylistApplication", "Session", "PasswordResetToken", "AuditLog", "RateLimit", "MenuItem", "SiteSetting", "Page", "HomeSection", "TeamMember", "TrustBadge", "Upload", "ContactMessage", "RecoveryCode", "LoginChallenge", "BookingSetting", "CatalogImage", "PackageService", "StylistService", "Package", "Service", "ServiceCategory", "Product", "ProductCategory", "StylistWorkingHours", "StylistBreak", "StylistTimeOff", "StylistRecurringBlock", "BookingPhoto", "BookingStatusHistory", "Booking", "BlogPostTag", "BlogPost", "BlogTag", "BlogCategory", "PortfolioEntry", "PortfolioConsent", "ConsentText", "PortfolioSetting", "Notification", "TicketEvent", "TicketAttachment", "TicketMessage", "Ticket", "TicketCategory", "LedgerEntry", "LedgerTransaction", "Wallet", "Settlement", "StylistCommission", "FinanceSetting", "FakeGatewayPayment", "Payment", "CartItem", "OrderStatusHistory", "OrderItem", "Order", "User"];

type Raw = { $executeRawUnsafe(sql: string): Promise<unknown>; $transaction<T>(fn: (tx: Raw) => Promise<T>): Promise<T> };

/** FOREIGN_KEY_CHECKS is per connection, so it runs in one transaction (one pooled connection). */
export async function wipeTables(db: unknown) {
  await (db as Raw).$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS=0");
    for (const t of ALL_TABLES) await tx.$executeRawUnsafe(`DELETE FROM \`${t}\``);
    await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS=1");
  });
}
