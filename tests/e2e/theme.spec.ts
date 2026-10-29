import { expect, test } from "@playwright/test";

const theme = (page: import("@playwright/test").Page) => page.locator("html").getAttribute("data-theme");

test("follows the OS dark preference on first visit", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/");
  expect(await theme(page)).toBe("dark");
  await ctx.close();
});

test("follows the OS light preference on first visit", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto("/");
  expect(await theme(page)).toBe("light");
  await ctx.close();
});

test("theme is applied before app JS loads (no flash)", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  // Hold back all app bundles; only the inline head script can set the theme.
  await page.route("**/_next/static/**/*.js", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await page.waitForFunction(() => document.body !== null);
  expect(await theme(page)).toBe("dark");
  await ctx.close();
});

test("manual choice persists across reloads and 'system' restores OS preference", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "dark" });
  const page = await ctx.newPage();
  await page.goto("/");
  const toggle = page.getByTestId("theme-toggle");
  await toggle.click(); // system -> light
  expect(await theme(page)).toBe("light");
  await page.reload();
  expect(await theme(page)).toBe("light");
  await page.getByTestId("theme-toggle").click(); // light -> dark
  expect(await theme(page)).toBe("dark");
  await page.getByTestId("theme-toggle").click(); // dark -> system
  expect(await page.evaluate(() => localStorage.getItem("rs-theme"))).toBeNull();
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => theme(page)).toBe("light");
  await ctx.close();
});

test("text and background colours change with the theme", async ({ browser }) => {
  for (const scheme of ["light", "dark"] as const) {
    const ctx = await browser.newContext({ colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto("/login");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe(scheme === "dark" ? "rgb(12, 12, 14)" : "rgb(250, 249, 246)");
    await ctx.close();
  }
});
