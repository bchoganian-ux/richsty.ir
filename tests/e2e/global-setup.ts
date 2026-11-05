import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "../../src/generated/prisma/client";
import { testDatabaseUrl } from "../support/test-db";
import { wipeTables } from "../support/tables";

export const ADMIN = { phone: "09129990000", password: "e2e-admin-password" };
export const STYLIST = { phone: "09129990001", password: "e2e-stylist-password" };
export const CUSTOMER = { phone: "09129990002", password: "e2e-customer-password" };
/** Second admin used only by the 2FA test (so the main admin keeps a password-only login). */
export const ADMIN_2FA = { phone: "09129990003", password: "e2e-admin2-password" };
/** Customer that the admin deactivates in the users test. */
export const VICTIM = { phone: "09129990004", password: "e2e-victim-password" };
/** Second stylist / customer for access-control (IDOR) checks in the booking and shop flows. */
export const STYLIST2 = { phone: "09129990005", password: "e2e-stylist2-password" };
export const CUSTOMER2 = { phone: "09129990006", password: "e2e-customer2-password" };
/** Senior stylist («آرایشگر ارشد»): a STYLIST with isSeniorStylist. */
export const SENIOR = { phone: "09129990007", password: "e2e-senior-password" };
/** Uploads written by the e2e server (git-ignored, wiped on every run). */
export const E2E_UPLOAD_DIR = "uploads/e2e";

export default async function setup() {
  const url = testDatabaseUrl();
  // Cached CMS data from a previous run must not survive the DB reset.
  rmSync(".next/cache/fetch-cache", { recursive: true, force: true });
  rmSync(E2E_UPLOAD_DIR, { recursive: true, force: true });
  execSync("npx prisma migrate deploy", { stdio: "ignore", env: { ...process.env, DATABASE_URL: url } });
  const db = new PrismaClient({ adapter: new PrismaMariaDb(url.replace(/^mysql:\/\//, "mariadb://")) });
  await wipeTables(db);
  const opts = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
  await db.user.create({ data: { name: "مدیر تست", phone: ADMIN.phone, passwordHash: await hash(ADMIN.password, opts), role: "SUPER_ADMIN" } });
  await db.user.create({ data: { name: "آرایشگر تست", phone: STYLIST.phone, passwordHash: await hash(STYLIST.password, opts), role: "STYLIST" } });
  await db.user.create({ data: { name: "مشتری تست", phone: CUSTOMER.phone, passwordHash: await hash(CUSTOMER.password, opts), role: "CUSTOMER" } });
  await db.user.create({ data: { name: "مدیر دوم", phone: ADMIN_2FA.phone, passwordHash: await hash(ADMIN_2FA.password, opts), role: "SUPER_ADMIN" } });
  await db.user.create({ data: { name: "مشتری غیرفعال‌شونده", phone: VICTIM.phone, passwordHash: await hash(VICTIM.password, opts), role: "CUSTOMER" } });
  await db.user.create({ data: { name: "آرایشگر دوم", phone: STYLIST2.phone, passwordHash: await hash(STYLIST2.password, opts), role: "STYLIST" } });
  await db.user.create({ data: { name: "مشتری دوم", phone: CUSTOMER2.phone, passwordHash: await hash(CUSTOMER2.password, opts), role: "CUSTOMER" } });
  await db.user.create({ data: { name: "آرایشگر ارشد تست", phone: SENIOR.phone, passwordHash: await hash(SENIOR.password, opts), role: "STYLIST", isSeniorStylist: true } });
  await db.siteSetting.create({ data: { id: "site", businessName: "ریچ استایل", tagline: "سالن تخصصی آرایش و پیرایش", workingHours: [], socialLinks: [] } });
  await db.menuItem.create({ data: { location: "HEADER", label: "خانه", href: "/", sortOrder: 0 } });
  await db.page.createMany({
    data: [
      { slug: "about", kind: "ABOUT", title: "درباره ما", body: "متن نمونه درباره ما", isPublished: true, sortOrder: 0 },
      { slug: "contact", kind: "CONTACT", title: "تماس با ما", body: "از فرم زیر پیام بگذارید.", isPublished: true, sortOrder: 1 },
      { slug: "terms", kind: "LEGAL", title: "قوانین و شرایط", body: "پیش‌نویس", isPublished: false, sortOrder: 2 },
    ],
  });
  await db.homeSection.createMany({
    data: [
      { type: "HERO", title: "سالن تخصصی آرایش و پیرایش", subtitle: "متن نمونه", ctaLabel: "ساخت حساب کاربری", ctaHref: "/register", sortOrder: 0 },
      { type: "SERVICES_PLACEHOLDER", title: "خدمات", sortOrder: 1 },
      { type: "TEAM", title: "تیم ما", sortOrder: 2 },
      { type: "CONTACT", title: "تماس با ما", ctaLabel: "ارسال پیام", ctaHref: "/contact", sortOrder: 3 },
      { type: "PORTFOLIO", title: "نمونه‌کارها", sortOrder: 4 },
      { type: "LATEST_POSTS", title: "از وبلاگ", sortOrder: 5 },
    ],
  });
  await db.$disconnect();
}
