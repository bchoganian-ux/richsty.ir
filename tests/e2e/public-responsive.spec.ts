import { expect, test } from "@playwright/test";
import { horizontalOverflow } from "./helpers";

// Runs in both the desktop and the mobile (Pixel 7) projects.
for (const path of ["/", "/about", "/team", "/contact", "/careers", "/services", "/packages", "/shop", "/portfolio", "/blog"]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`${path} in ${scheme} theme: one h1, no horizontal scroll`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      expect(await page.locator("html").getAttribute("data-theme")).toBe(scheme);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bg).toBe(scheme === "dark" ? "rgb(12, 12, 14)" : "rgb(250, 249, 246)");
      await expect(page.locator("h1")).toHaveCount(1);
      expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
      // Every image needs alt text.
      expect(await page.locator("img:not([alt]), img[alt='']").count()).toBe(0);
    });
  }
}
