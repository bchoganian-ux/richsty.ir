import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN, CUSTOMER, STYLIST } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

const png = (c: string) => sharp({ create: { width: 300, height: 300, channels: 3, background: c } }).png().toBuffer();
let bookingId = "";
let customerName = "";

test.beforeAll(async () => {
  await clearRateLimits();
  const db = testDb();
  const [c, s] = await Promise.all([db.user.findUniqueOrThrow({ where: { phone: CUSTOMER.phone } }), db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } })]);
  customerName = c.name;
  const start = new Date(Date.now() + 20 * 60_000); // arrival can be marked from 60 min before start
  bookingId = (await db.booking.create({ data: { customerId: c.id, stylistId: s.id, itemName: "رنگ مو نمونه‌کار", startsAt: start, endsAt: new Date(start.getTime() + 3_600_000), durationMin: 60, priceRials: 1n, status: "AWAITING_APPOINTMENT" } })).id;
  await db.$disconnect();
});

async function addPhoto(page: Page, kind: "BEFORE" | "AFTER", color: string) {
  const f = page.getByTestId(`photo-form-${kind}`);
  await f.getByLabel(kind === "AFTER" ? "عکس «بعد»" : "عکس «قبل»").setInputFiles({ name: "p.png", mimeType: "image/png", buffer: await png(color) });
  await f.getByLabel("متن جایگزین تصویر (alt)").fill(kind === "AFTER" ? "بعد" : "قبل");
  await f.getByRole("button", { name: "افزودن عکس" }).click();
  await expect(page.getByTestId(`photo-${kind}`)).toHaveCount(1);
}

test.describe("consent-aware portfolio", () => {
  test.describe.configure({ mode: "serial" });
  let customer: { context: BrowserContext; page: Page };
  let admin: { context: BrowserContext; page: Page };
  let publicUrls: string[] = [];
  let privatePhoto = "";

  test.beforeAll(async ({ browser }) => {
    customer = await loggedInPage(browser, CUSTOMER);
    admin = await loggedInPage(browser, ADMIN);
    for (const x of [customer, admin]) x.page.on("dialog", (d) => d.accept());
  });
  test.afterAll(async () => {
    await customer.context.close();
    await admin.context.close();
  });

  test("completed booking with before/after photos and no consent → draft that cannot be published", async ({ browser }) => {
    const c = customer.page;
    await c.goto(`/account/bookings/${bookingId}`);
    await expect(c.getByTestId("consent-status")).toContainText("اجازه‌ای داده نشده است");
    await expect(c.getByTestId("consent-form").locator('input[type="radio"]:checked')).toHaveCount(0); // nothing pre-selected
    await addPhoto(c, "BEFORE", "#3b2a1a");
    privatePhoto = (await c.getByTestId("photo-BEFORE").getAttribute("src"))!.replace("?size=thumb", "");

    const s = await loggedInPage(browser, STYLIST);
    await s.page.goto(`/stylist/bookings/${bookingId}`);
    await s.page.getByTestId("transition-IN_PROGRESS").getByRole("button").click();
    await addPhoto(s.page, "AFTER", "#c99a6b");
    await s.page.getByTestId("transition-AWAITING_FINAL_CONFIRMATION").getByRole("button").click();
    await expect(s.page.getByTestId("booking-detail").getByTestId("booking-status")).toHaveText("در انتظار تأیید نهایی مشتری");
    await s.context.close();

    await c.reload();
    await c.getByTestId("transition-COMPLETED").getByRole("button").click();
    await expect(c.getByTestId("booking-detail").getByTestId("booking-status")).toHaveText("انجام‌شده");

    const a = admin.page;
    await a.goto("/admin/portfolio");
    const row = a.getByTestId("pf-row").filter({ hasText: "رنگ مو نمونه‌کار" });
    await expect(row).toHaveCount(1);
    await expect(row.getByTestId("pf-blocker")).toContainText("اجازه انتشار نداده");
    await expect(row.getByTestId("pf-publish")).toHaveCount(0);
  });

  test("with PUBLIC consent the admin publishes; /portfolio shows it without any customer data", async () => {
    const c = customer.page;
    await c.goto(`/account/bookings/${bookingId}`);
    await c.getByTestId("consent-form").getByLabel(/انتشار در نمونه‌کارهای عمومی/).check();
    await c.getByTestId("consent-form").getByRole("button", { name: "ثبت انتخاب" }).click();
    await expect(c.getByTestId("consent-status")).toContainText("انتشار در نمونه‌کارهای عمومی سایت");

    const a = admin.page;
    await a.goto("/admin/portfolio");
    const row = a.getByTestId("pf-row").filter({ hasText: "رنگ مو نمونه‌کار" });
    await row.getByTestId("pf-publish").getByRole("button").click();
    await expect(row.getByTestId("pf-unpublish")).toBeVisible();

    const pub = await customer.context.browser()!.newContext();
    const g = await pub.newPage();
    await g.goto("/portfolio");
    const card = g.getByTestId("portfolio-card").filter({ hasText: "رنگ مو نمونه‌کار" });
    await expect(card).toHaveCount(1);
    publicUrls = await card.locator("img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).getAttribute("src")!));
    for (const u of publicUrls) expect((await g.request.get(u)).status()).toBe(200);
    await card.click();
    await expect(g.getByTestId("before-after")).toBeVisible();
    await g.getByTestId("compare-range").focus();
    await g.keyboard.press("End");
    await expect(g.getByTestId("compare-range")).toHaveValue("100");
    const html = await g.content();
    for (const secret of [customerName, CUSTOMER.phone, bookingId]) expect(html).not.toContain(secret);
    // Private originals stay private.
    expect((await g.request.get(privatePhoto)).status()).toBe(404);
    await pub.close();
  });

  test("home carousel: prev/next work; no autoplay with reduced motion", async ({ browser }) => {
    // Second entry (manual, with an admin consent declaration) so the carousel has two slides.
    const a = admin.page;
    await a.goto("/admin/portfolio/new");
    const f = a.getByTestId("pf-manual-form");
    await f.getByLabel("عنوان خدمت").fill("کوتاهی نمونه دستی");
    await f.getByLabel("عکس قبل").setInputFiles({ name: "b.png", mimeType: "image/png", buffer: await png("#222222") });
    await f.getByLabel("عکس بعد").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await png("#dddddd") });
    await f.getByRole("button", { name: "ثبت پیش‌نویس" }).click();
    await expect(f.getByText("تأیید کنید که رضایت کتبی مشتری را دارید.")).toBeVisible();
    await f.getByLabel(/رضایت صریح مشتری/).check();
    await f.getByLabel(/توضیح رضایت/).fill("رضایت‌نامه کتبی امضاشده در پرونده سالن");
    await f.getByRole("button", { name: "ثبت پیش‌نویس" }).click();
    await expect(a).toHaveURL(/\/admin\/portfolio\?created=/);
    await a.getByTestId("pf-row").filter({ hasText: "کوتاهی نمونه دستی" }).getByTestId("pf-publish").getByRole("button").click();
    await expect(a.getByTestId("pf-row").filter({ hasText: "کوتاهی نمونه دستی" }).getByTestId("pf-unpublish")).toBeVisible();

    const normal = await browser.newContext({ reducedMotion: "no-preference" });
    const p = await normal.newPage();
    await p.goto("/");
    const car = p.getByTestId("portfolio-carousel");
    await expect(car).toHaveAttribute("data-autoplay", "on");
    const idx = () => car.getByTestId("carousel-slide").getAttribute("data-index");
    const first = await idx();
    await p.getByTestId("carousel-next").click();
    expect(await idx()).not.toBe(first);
    await p.getByTestId("carousel-prev").click();
    expect(await idx()).toBe(first);
    await normal.close();

    const reduced = await browser.newContext({ reducedMotion: "reduce" });
    const r = await reduced.newPage();
    await r.goto("/");
    await expect(r.getByTestId("portfolio-carousel")).toHaveAttribute("data-autoplay", "off");
    await reduced.close();
  });

  test("customer withdraws → gone from /portfolio and public image URLs are 404", async () => {
    const c = customer.page;
    await c.goto(`/account/bookings/${bookingId}`);
    await c.getByTestId("consent-withdraw").getByRole("button", { name: "لغو اجازه" }).click();
    await expect(c.getByTestId("consent-status")).toContainText("اجازه‌ای داده نشده است");
    await c.goto("/portfolio");
    await expect(c.getByTestId("portfolio-card").filter({ hasText: "رنگ مو نمونه‌کار" })).toHaveCount(0);
    for (const u of publicUrls) expect((await c.request.get(u)).status()).toBe(404);
    await admin.page.goto("/admin/portfolio?status=WITHDRAWN");
    await expect(admin.page.getByTestId("pf-row").filter({ hasText: "رنگ مو نمونه‌کار" })).toHaveCount(1); // kept as a record
  });
});

test.describe("blog", () => {
  test.describe.configure({ mode: "serial" });

  test("admin creates a draft (404 publicly), publishes (visible with JSON-LD), unpublishes (404 again)", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, ADMIN);
    await page.goto("/admin/blog");
    await page.getByText("مطلب جدید").click();
    const f = page.getByTestId("post-form");
    await f.getByLabel("عنوان", { exact: true }).fill("راهنمای مراقبت از موی رنگ‌شده");
    await f.getByLabel("نامک (آدرس: /blog/…)").fill("colored-hair-care");
    await f.getByLabel("خلاصه (اختیاری)").fill("چند نکته ساده برای ماندگاری رنگ مو.");
    await f.getByLabel(/^متن \(Markdown/).fill("## شستشو\nاز شامپوی مخصوص استفاده کنید.\n\n<script>alert(1)</script>");
    await f.getByRole("button", { name: "ساخت پیش‌نویس" }).click();
    await expect(page).toHaveURL(/\/admin\/blog\/[a-z0-9]+$/);
    expect((await page.request.get("/blog/colored-hair-care")).status()).toBe(404);

    await page.getByTestId("post-PUBLISHED").getByRole("button").click();
    await expect(page.getByTestId("post-DRAFT")).toBeVisible();
    const pub = await browser.newContext();
    const g = await pub.newPage();
    await g.goto("/blog");
    await expect(g.getByTestId("post-card").filter({ hasText: "راهنمای مراقبت از موی رنگ‌شده" })).toBeVisible();
    await g.goto("/blog?q=" + encodeURIComponent("رنگ"));
    await expect(g.getByTestId("post-card")).toHaveCount(1);
    await g.goto("/blog/colored-hair-care");
    await expect(g.getByTestId("page-title")).toHaveText("راهنمای مراقبت از موی رنگ‌شده");
    await expect(g.getByText("<script>alert(1)</script>")).toBeVisible(); // shown as text, never run
    const ld = JSON.parse((await g.locator('script[type="application/ld+json"]').textContent())!);
    expect(ld).toMatchObject({ "@type": "Article", headline: "راهنمای مراقبت از موی رنگ‌شده" });
    expect(await (await g.request.get("/sitemap.xml")).text()).toContain("/blog/colored-hair-care");
    await g.goto("/");
    await expect(g.getByTestId("home-section-LATEST_POSTS").getByTestId("post-card")).toHaveCount(1);
    await pub.close();

    await page.getByTestId("post-DRAFT").getByRole("button").click();
    await expect(page.getByTestId("post-PUBLISHED")).toBeVisible();
    expect((await page.request.get("/blog/colored-hair-care")).status()).toBe(404);
    expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("/blog/colored-hair-care");
    await context.close();
  });

  test("customers and stylists cannot open portfolio/blog admin pages", async ({ browser }) => {
    for (const user of [CUSTOMER, STYLIST]) {
      const { context, page } = await loggedInPage(browser, user);
      for (const p of ["/admin/portfolio", "/admin/portfolio/new", "/admin/blog", "/admin/blog/taxonomy"]) {
        await page.goto(p);
        await expect(page.getByTestId("forbidden")).toBeVisible();
      }
      await context.close();
    }
  });
});
