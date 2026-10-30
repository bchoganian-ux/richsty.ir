import { db } from "@/lib/db";

export async function resetDb() {
  await db.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS=0");
  for (const t of ["Session", "PasswordResetToken", "AuditLog", "RateLimit", "MenuItem", "SiteSetting", "Page", "HomeSection", "TeamMember", "TrustBadge", "Upload", "ContactMessage", "RecoveryCode", "LoginChallenge", "BookingSetting", "CatalogImage", "PackageService", "StylistService", "Package", "Service", "ServiceCategory", "Product", "ProductCategory", "User"]) await db.$executeRawUnsafe(`DELETE FROM \`${t}\``);
  await db.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS=1");
}
