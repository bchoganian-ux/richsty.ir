import { expect, test } from "@playwright/test";

for (const path of ["/", "/login", "/register"]) {
  test(`no horizontal scroll on mobile: ${path}`, async ({ page }) => {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByTestId("theme-toggle")).toBeVisible();
  });
}
