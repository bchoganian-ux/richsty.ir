import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN, CUSTOMER, SENIOR, STYLIST } from "./global-setup";
import { clearRateLimits, horizontalOverflow, loggedInPage } from "./helpers";

// New Phase Three pages, in both projects (desktop + Pixel 7) and both themes.
const AREAS = [
  { name: "admin", user: ADMIN, paths: ["/admin", "/admin/users", "/admin/users/new", "/admin/audit", "/admin/security", "/admin/profile", "/admin/catalog/services", "/admin/shop/products", "/admin/bookings", "/admin/schedules", "/admin/booking-settings", "/admin/orders", "/admin/finance", "/admin/finance/ledger", "/admin/finance/settings", "/admin/tickets", "/admin/tickets/categories", "/admin/portfolio", "/admin/blog", "/admin/reports", "/admin/system", "/admin/applications"] },
  { name: "customer", user: CUSTOMER, paths: ["/account", "/account/profile", "/account/security", "/account/bookings", "/book", "/cart", "/account/orders", "/account/wallet", "/account/tickets", "/account/tickets/new", "/notifications"] },
  { name: "stylist", user: STYLIST, paths: ["/stylist", "/stylist/profile", "/stylist/security", "/stylist/bookings", "/stylist/schedule", "/stylist/wallet", "/stylist/tickets"] },
  { name: "senior", user: SENIOR, paths: ["/stylist/senior", "/stylist/senior/bookings", "/stylist/senior/schedules", "/stylist/senior/orders", "/stylist/senior/finance", "/stylist/senior/applications"] },
];

for (const area of AREAS) {
  test.describe(`${area.name} dashboard layout`, () => {
    test.describe.configure({ mode: "serial" });
    let context: BrowserContext;
    let page: Page;
    test.beforeAll(async ({ browser }, info) => {
      await clearRateLimits();
      ({ context, page } = await loggedInPage(browser, area.user, info.project.use));
    });
    test.afterAll(async () => {
      await context.close();
    });
    for (const path of area.paths) {
      test(`${path}: light + dark, no horizontal scroll`, async () => {
        for (const scheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme: scheme });
          await page.goto(path);
          expect(await page.locator("html").getAttribute("data-theme")).toBe(scheme);
          const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          expect(bg).toBe(scheme === "dark" ? "rgb(12, 12, 14)" : "rgb(250, 249, 246)");
          await expect(page.getByTestId("forbidden")).toHaveCount(0);
          await expect(page.locator("h1")).toHaveCount(1);
          expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
        }
      });
    }
  });
}
