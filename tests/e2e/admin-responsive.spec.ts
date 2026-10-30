import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN } from "./global-setup";
import { horizontalOverflow, loggedInPage } from "./helpers";

// Runs in both the desktop and the mobile (Pixel 7) projects.
test.describe("admin pages layout", () => {
  test.describe.configure({ mode: "serial" });
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }, info) => {
    ({ context, page } = await loggedInPage(browser, ADMIN, info.project.use));
  });
  test.afterAll(async () => {
    await context.close();
  });

  for (const path of ["/admin", "/admin/settings", "/admin/menus"]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${path} in ${scheme} theme has no horizontal scroll`, async () => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path);
        expect(await page.locator("html").getAttribute("data-theme")).toBe(scheme);
        const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        expect(bg).toBe(scheme === "dark" ? "rgb(12, 12, 14)" : "rgb(250, 249, 246)");
        await expect(page.getByTestId("forbidden")).toHaveCount(0);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      });
    }
  }
});
