import { execSync } from "node:child_process";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "../../src/generated/prisma/client";
import { testDatabaseUrl } from "../support/test-db";

export const ADMIN = { phone: "09129990000", password: "e2e-admin-password" };
export const STYLIST = { phone: "09129990001", password: "e2e-stylist-password" };

export default async function setup() {
  const url = testDatabaseUrl();
  execSync("npx prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
  const db = new PrismaClient({ adapter: new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://")) });
  await db.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS=0");
  for (const t of ["Session", "PasswordResetToken", "AuditLog", "RateLimit", "User"]) await db.$executeRawUnsafe(`DELETE FROM \`${t}\``);
  await db.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS=1");
  const opts = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
  await db.user.create({ data: { name: "مدیر تست", phone: ADMIN.phone, passwordHash: await hash(ADMIN.password, opts), role: "SUPER_ADMIN" } });
  await db.user.create({ data: { name: "آرایشگر تست", phone: STYLIST.phone, passwordHash: await hash(STYLIST.password, opts), role: "STYLIST" } });
  await db.$disconnect();
}
