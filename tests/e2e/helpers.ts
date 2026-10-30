import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../src/generated/prisma/client";
import { testDatabaseUrl } from "../support/test-db";
import { expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";

export async function login(page: Page, phone: string, password: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("شماره موبایل").fill(phone);
  await page.getByLabel("رمز عبور").fill(password);
  await page.getByRole("button", { name: "ورود" }).click();
}

/** New browser context that is already logged in (one login per call). */
export async function loggedInPage(browser: Browser, user: { phone: string; password: string }, options: BrowserContextOptions = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await login(page, user.phone, user.password);
  await expect(page).not.toHaveURL(/\/login/);
  return { context, page };
}

export async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Direct access to the e2e test database (for checks and for resetting rate limits between specs). */
export function testDb() {
  return new PrismaClient({ adapter: new PrismaMariaDb(testDatabaseUrl().replace(/^mysql:\/\//, "mariadb://")) });
}

/** The whole suite logs in from one IP; clear the login rate-limit counters so later specs are not throttled. */
export async function clearRateLimits() {
  const db = testDb();
  await db.rateLimit.deleteMany({});
  await db.$disconnect();
}
