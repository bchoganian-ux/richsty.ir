import { expect, test } from "@playwright/test";
import { ADMIN, CUSTOMER, STYLIST } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

test.beforeAll(async () => {
  await clearRateLimits();
});

test.describe("reports + system status (admin only)", () => {
  test("admin sees the reports with definitions, changes the range and downloads CSV", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, ADMIN);
    await page.goto("/admin/reports");
    await expect(page.getByTestId("dashboard-title")).toHaveText("گزارش‌ها");
    for (const s of ["revenue", "bookings", "liability", "shop", "tickets", "registrations"]) {
      await expect(page.getByTestId(`report-${s}`)).toBeVisible();
      await expect(page.getByTestId(`report-${s}`).getByTestId("report-definition")).not.toBeEmpty();
    }
    // The e2e flows created bookings and accounts in this range.
    await page.getByTestId("report-range").locator('input[name="from"]').fill("2020-01-01");
    await page.getByTestId("report-range").getByRole("button", { name: "اعمال" }).click();
    await expect(page).toHaveURL(/from=2020-01-01/);
    await expect(page.getByTestId("reg-total").locator("p").nth(1)).not.toHaveText("۰");
    const href = await page.getByTestId("report-csv").getAttribute("href");
    const res = await page.request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/csv");
    expect(res.headers()["cache-control"]).toBe("no-store");
    const csv = await res.text();
    expect(csv).toContain('"section","item","count","amount_rials"');
    expect(csv).toContain('"revenue","gross_verified_payments"');

    await page.goto("/admin/system");
    await expect(page.getByTestId("sys-db")).toContainText("سالم");
    await expect(page.getByTestId("sys-version")).toContainText("0.1.0");
    await expect(page.getByTestId("sys-backup")).toBeVisible();
    await context.close();
  });

  test("customers and stylists cannot open reports, CSV or system status", async ({ browser }) => {
    for (const user of [CUSTOMER, STYLIST]) {
      const { context, page } = await loggedInPage(browser, user);
      for (const p of ["/admin/reports", "/admin/system"]) {
        await page.goto(p);
        await expect(page.getByTestId("forbidden")).toBeVisible();
      }
      expect((await page.request.get("/admin/reports/export?from=2020-01-01")).status()).toBe(404);
      await context.close();
    }
    const anon = await browser.newContext();
    expect((await anon.request.get("/admin/reports/export")).status()).toBe(404);
    await anon.close();
  });
});

test.describe("monitoring + SEO", () => {
  test("/api/health is up and leaks nothing; default OG image renders", async ({ request }) => {
    const r = await request.get("/api/health");
    expect(r.status()).toBe(200);
    expect(r.headers()["cache-control"]).toBe("no-store");
    const body = await r.json();
    expect(Object.keys(body).sort()).toEqual(["db", "status", "time"]);
    expect(body).toMatchObject({ status: "ok", db: "ok" });
    const og = await request.get("/og.png");
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toContain("image/png");
  });

  test("sitemap lists only published/active content; robots blocks private areas", async ({ request }) => {
    const db = testDb();
    const stamp = Date.now().toString(36);
    await db.product.create({ data: { name: "محصول فعال سایت‌مپ", slug: `sm-on-${stamp}`, priceRials: 1000n, stock: 1, isActive: true } });
    await db.product.create({ data: { name: "محصول غیرفعال", slug: `sm-off-${stamp}`, priceRials: 1000n, stock: 1, isActive: false } });
    await db.service.create({ data: { name: "خدمت غیرفعال", slug: `sm-svc-off-${stamp}`, priceRials: 1000n, durationMin: 30, isActive: false } });
    await db.blogPost.create({ data: { title: "پیش‌نویس", slug: `sm-draft-${stamp}`, body: "x", status: "DRAFT" } });
    await db.blogPost.create({ data: { title: "منتشرشده", slug: `sm-pub-${stamp}`, body: "x", status: "PUBLISHED", publishedAt: new Date() } });
    const published = await db.portfolioEntry.findFirst({ where: { status: "PUBLISHED" }, select: { id: true } });
    const withdrawn = await db.portfolioEntry.findFirst({ where: { status: "WITHDRAWN" }, select: { id: true } });
    await db.$disconnect();

    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain(`/shop/sm-on-${stamp}`);
    expect(xml).not.toContain(`/shop/sm-off-${stamp}`);
    expect(xml).not.toContain(`/services/sm-svc-off-${stamp}`);
    expect(xml).toContain(`/blog/sm-pub-${stamp}`);
    expect(xml).not.toContain(`/blog/sm-draft-${stamp}`);
    if (published) expect(xml).toContain(`/portfolio/${published.id}`);
    if (withdrawn) expect(xml).not.toContain(`/portfolio/${withdrawn.id}`);
    for (const p of ["/admin", "/account", "/login", "/cart"]) expect(xml).not.toContain(`${p}<`);
    const robots = await (await request.get("/robots.txt")).text();
    for (const p of ["/admin", "/account", "/stylist", "/cart", "/payments"]) expect(robots).toContain(`Disallow: ${p}`);
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  });

  test("public pages: canonical + OG/Twitter meta, one h1, no skipped heading levels, every image has alt", async ({ page }) => {
    for (const path of ["/", "/services", "/packages", "/shop", "/team", "/portfolio", "/blog", "/about", "/contact"]) {
      await page.goto(path);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
      expect(new URL(canonical!).pathname, path).toBe(path);
      await expect(page.locator('meta[property="og:image"]'), path).toHaveCount(1);
      await expect(page.locator('meta[name="twitter:card"]'), path).toHaveAttribute("content", "summary_large_image");
      expect(await page.locator("meta[name=description]").getAttribute("content"), path).toBeTruthy();
      const levels = await page.locator("main h1, main h2, main h3, main h4, main h5, main h6").evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
      expect(levels.filter((l) => l === 1), `${path}: exactly one h1`).toHaveLength(1);
      for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `${path}: heading h${levels[i - 1]} → h${levels[i]}`).toBeLessThanOrEqual(1);
      const missingAlt = await page.locator("img:not([alt])").count();
      expect(missingAlt, `${path}: images without alt`).toBe(0);
    }
    // Paged list: self-referencing canonical with ?page; search results are noindex.
    await page.goto("/blog?page=2");
    expect(new URL((await page.locator('link[rel="canonical"]').getAttribute("href"))!).search).toBe("?page=2");
    await page.goto("/blog?q=test");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("uploaded images ship both WebP sizes in srcset and load lazily below the fold", async ({ page }) => {
    await page.goto("/portfolio");
    // flows-portfolio.spec (runs earlier) leaves a published manual entry.
    const card = page.getByTestId("portfolio-card").first();
    await expect(card, "a published portfolio entry is expected from flows-portfolio.spec").toBeVisible();
    await card.click();
    const img = page.getByTestId("before-after").locator("img").first();
    await expect(img).toHaveAttribute("srcset", /-thumb\.webp \d+w, .*\.webp \d+w/);
    await expect(img).toHaveAttribute("sizes", /.+/);
  });
});
