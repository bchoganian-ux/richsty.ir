import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { hash } from "@node-rs/argon2";
import sharp from "sharp";
import { ADMIN } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

// Phase 9C: one fresh customer and one fresh stylist go through every phase in a row, against the
// production build: register → book → stylist flow → completion with photos → consent → publish →
// withdraw (unpublished, kept as a record) → shop order paid via the fake gateway → refund → ticket → reports.

const SLUG = "e2e-journey";
const PRODUCT = "e2e-journey-product";
const STYLIST_J = { phone: "09129990100", password: "journey-stylist-password" };
const CUSTOMER_J = { name: "مشتری سفر کامل", phone: "09129990101", password: "journey-customer-password" };
const DAY = 86_400_000;
const tehranDay = (offsetDays: number) => new Date(Date.now() + 210 * 60_000 + offsetDays * DAY).toISOString().slice(0, 10);
const png = (c: string) => sharp({ create: { width: 300, height: 300, channels: 3, background: c } }).png().toBuffer();
const num = (s: string) => Number(s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^\d]/g, "") || "0");
const RANGE = `/admin/reports?from=${tehranDay(-1)}&to=${tehranDay(10)}`;

async function readReport(page: Page) {
  await page.goto(RANGE);
  const v = async (id: string) => num((await page.getByTestId(id).locator("p").nth(1).textContent()) ?? "");
  return { reg: await v("reg-total"), completed: await v("bk-completed"), gross: await v("rev-gross"), refunds: await v("rev-refunds"), orders: await v("shop-orders") };
}

async function addPhoto(page: Page, kind: "BEFORE" | "AFTER", color: string) {
  const f = page.getByTestId(`photo-form-${kind}`);
  await f.getByLabel(kind === "AFTER" ? "عکس «بعد»" : "عکس «قبل»").setInputFiles({ name: "p.png", mimeType: "image/png", buffer: await png(color) });
  await f.getByLabel("متن جایگزین تصویر (alt)").fill(kind === "AFTER" ? "بعد" : "قبل");
  await f.getByRole("button", { name: "افزودن عکس" }).click();
  await expect(page.getByTestId(`photo-${kind}`)).toHaveCount(1);
}

const bookingStatus = (p: Page) => p.getByTestId("booking-detail").getByTestId("booking-status");
const orderStatus = (p: Page) => p.getByTestId("order-detail").getByTestId("order-status");

test.describe("cross-phase journeys (production build)", () => {
  test.describe.configure({ mode: "serial" });
  let admin: { context: BrowserContext; page: Page };
  let customer: { context: BrowserContext; page: Page };
  let stylist: { context: BrowserContext; page: Page };
  let before: Awaited<ReturnType<typeof readReport>>;
  let bookingId = "";
  let orderId = "";

  test.beforeAll(async ({ browser }) => {
    await clearRateLimits();
    const db = testDb();
    const s = await db.user.create({ data: { name: "آرایشگر سفر کامل", phone: STYLIST_J.phone, role: "STYLIST", passwordHash: await hash(STYLIST_J.password, { memoryCost: 19456, timeCost: 2, parallelism: 1 }) } });
    const service = await db.service.create({ data: { name: "خدمت سفر کامل", slug: SLUG, priceRials: 3000000n, durationMin: 60 } });
    await db.stylistService.create({ data: { stylistId: s.id, serviceId: service.id } });
    await db.stylistWorkingHours.createMany({ data: Array.from({ length: 7 }, (_, weekday) => ({ stylistId: s.id, weekday, startMin: 9 * 60, endMin: 21 * 60 })) });
    await db.product.create({ data: { name: "محصول سفر کامل", slug: PRODUCT, priceRials: 900000n, stock: 5 } });
    await db.$disconnect();
    admin = await loggedInPage(browser, ADMIN);
    stylist = await loggedInPage(browser, STYLIST_J);
    for (const x of [admin, stylist]) x.page.on("dialog", (d) => d.accept());
    before = await readReport(admin.page);
  });
  test.afterAll(async () => {
    for (const x of [admin, customer, stylist]) await x?.context.close();
  });

  test("register → book → stylist flow → completed with before/after photos", async ({ browser }) => {
    const context = await browser.newContext();
    const c = await context.newPage();
    c.on("dialog", (d) => d.accept());
    customer = { context, page: c };
    await c.goto("/register");
    await c.getByLabel("نام و نام خانوادگی").fill(CUSTOMER_J.name);
    await c.getByLabel("شماره موبایل").fill(CUSTOMER_J.phone);
    await c.getByLabel(/رمز عبور/).fill(CUSTOMER_J.password);
    await c.getByRole("button", { name: "ثبت‌نام" }).click();
    await expect(c).toHaveURL(/\/account$/);

    await c.goto(`/services/${SLUG}`);
    await c.getByTestId("book-button").click();
    await c.getByTestId("stylist-list").getByRole("link").first().click();
    await c.locator(`[data-date="${tehranDay(2)}"]`).click();
    await c.getByTestId("slot-list").locator("label").first().click();
    await c.getByRole("button", { name: "ثبت رزرو" }).click();
    await expect(c).toHaveURL(/\/account\/bookings\/[a-z0-9]+$/);
    bookingId = c.url().split("/").pop()!;
    await expect(bookingStatus(c)).toHaveText("در انتظار تأیید آرایشگر");
    await addPhoto(c, "BEFORE", "#2b1d12");

    const s = stylist.page;
    await s.goto(`/stylist/bookings/${bookingId}`);
    await s.getByTestId("transition-AWAITING_APPOINTMENT").getByRole("button").click();
    await expect(bookingStatus(s)).toHaveText("تأییدشده، در انتظار نوبت");
    // The appointment time arrives (moved to 20 minutes from now in the test DB).
    const db = testDb();
    const start = new Date(Date.now() + 20 * 60_000);
    await db.booking.update({ where: { id: bookingId }, data: { startsAt: start, endsAt: new Date(start.getTime() + 3_600_000) } });
    await db.$disconnect();
    await s.reload();
    await s.getByTestId("transition-IN_PROGRESS").getByRole("button").click();
    await expect(bookingStatus(s)).toHaveText("در حال انجام");
    await addPhoto(s, "AFTER", "#d8b48a");
    await s.getByTestId("transition-AWAITING_FINAL_CONFIRMATION").getByRole("button").click();
    await expect(bookingStatus(s)).toHaveText("در انتظار تأیید نهایی مشتری");

    await c.reload();
    await c.getByTestId("transition-COMPLETED").getByRole("button").click();
    await expect(bookingStatus(c)).toHaveText("انجام‌شده");
  });

  test("consent → admin publishes → public portfolio → customer withdraws → unpublished but kept", async ({ browser }) => {
    const c = customer.page;
    const a = admin.page;
    await a.goto("/admin/portfolio");
    const row = a.getByTestId("pf-row").filter({ hasText: "خدمت سفر کامل" });
    await expect(row.getByTestId("pf-publish")).toHaveCount(0); // draft exists but no consent yet

    await c.goto(`/account/bookings/${bookingId}`);
    await c.getByTestId("consent-form").getByLabel(/انتشار در نمونه‌کارهای عمومی/).check();
    await c.getByTestId("consent-form").getByRole("button", { name: "ثبت انتخاب" }).click();
    await expect(c.getByTestId("consent-status")).toContainText("انتشار در نمونه‌کارهای عمومی سایت");

    await a.reload();
    await row.getByTestId("pf-publish").getByRole("button").click();
    await expect(row.getByTestId("pf-unpublish")).toBeVisible();
    const guest = await browser.newContext();
    const g = await guest.newPage();
    await g.goto("/portfolio");
    const card = g.getByTestId("portfolio-card").filter({ hasText: "خدمت سفر کامل" });
    await expect(card).toHaveCount(1);
    const urls = await card.locator("img").evaluateAll((imgs) => imgs.map((i) => (i as HTMLImageElement).getAttribute("src")!));
    expect(await g.content()).not.toContain(CUSTOMER_J.phone);

    await c.goto(`/account/bookings/${bookingId}`);
    await c.getByTestId("consent-withdraw").getByRole("button", { name: "لغو اجازه" }).click();
    await expect(c.getByTestId("consent-status")).toContainText("اجازه‌ای داده نشده است");
    await g.goto("/portfolio");
    await expect(g.getByTestId("portfolio-card").filter({ hasText: "خدمت سفر کامل" })).toHaveCount(0);
    for (const u of urls) expect((await g.request.get(u)).status()).toBe(404);
    await guest.close();
    await a.goto("/admin/portfolio?status=WITHDRAWN");
    await expect(a.getByTestId("pf-row").filter({ hasText: "خدمت سفر کامل" })).toHaveCount(1); // not deleted
  });

  test("shop order paid through the fake gateway → admin refunds to the wallet", async () => {
    const c = customer.page;
    await c.goto(`/shop/${PRODUCT}`);
    await c.getByTestId("add-to-cart").getByRole("button", { name: "افزودن به سبد" }).click();
    await expect(c.getByText("به سبد خرید اضافه شد.")).toBeVisible();
    await c.goto("/cart");
    await c.getByRole("button", { name: "ثبت سفارش" }).click();
    await expect(c).toHaveURL(/\/account\/orders\/[a-z0-9]+$/);
    orderId = c.url().split("/").pop()!;
    await c.getByTestId("pay-online").getByRole("button", { name: "پرداخت آنلاین" }).click();
    await c.getByRole("button", { name: "پرداخت موفق" }).click();
    await expect(c).toHaveURL(new RegExp(`/account/orders/${orderId}\\?payment=verified$`));
    await expect(orderStatus(c)).toHaveText("پرداخت‌شده");

    const a = admin.page;
    await a.goto(`/admin/orders/${orderId}`);
    const start = a.getByTestId("order-transition-REFUND_PENDING");
    await start.getByRole("button", { name: "لغو و بازپرداخت" }).click();
    await start.getByLabel("دلیل").fill("آزمون سفر کامل");
    await start.getByRole("button", { name: "لغو و بازپرداخت" }).click();
    await a.getByTestId("refund-complete").getByLabel("روش بازپرداخت").selectOption("WALLET");
    await a.getByTestId("refund-complete").getByRole("button", { name: "ثبت بازپرداخت" }).click();
    await expect(orderStatus(a)).toHaveText("بازپرداخت‌شده");

    await c.goto("/account/wallet");
    await expect(c.getByTestId("balance-value")).toHaveText("۹۰۰٬۰۰۰ ریال");
    await a.goto("/admin/finance");
    await expect(a.getByTestId("reconcile-ok")).toBeVisible();
  });

  test("ticket about the booking → the stylist replies → the customer sees it", async () => {
    const c = customer.page;
    await c.goto(`/account/bookings/${bookingId}`);
    await c.getByTestId("ticket-about-booking").click();
    await c.getByLabel("موضوع").fill("سؤال سفر کامل");
    await c.getByLabel("توضیح").fill("برای نوبت بعدی چه زمانی خالی است؟");
    await c.getByRole("button", { name: "ثبت تیکت" }).click();
    await expect(c).toHaveURL(/\/account\/tickets\/(?!new$)[a-z0-9]+$/);
    const ticketUrl = c.url();

    const s = stylist.page;
    await s.goto("/stylist/tickets");
    await s.getByTestId("ticket-row").filter({ hasText: "سؤال سفر کامل" }).click();
    await s.getByTestId("reply-form").getByLabel("پیام").fill("هفته بعد صبح‌ها خالی است.");
    await s.getByTestId("reply-form").getByRole("button", { name: "ارسال" }).click();
    await expect(s.getByTestId("ticket-message").filter({ hasText: "صبح‌ها خالی" })).toBeVisible();

    await c.goto(ticketUrl);
    await expect(c.getByTestId("ticket-message").filter({ hasText: "صبح‌ها خالی" })).toBeVisible();
  });

  test("reports reflect the journey", async () => {
    const after = await readReport(admin.page);
    expect(after.reg - before.reg).toBe(1); // the new customer (the stylist was created before the first read)
    expect(after.completed - before.completed).toBe(1);
    expect(after.orders - before.orders).toBe(1);
    expect(after.gross - before.gross).toBe(900000);
    expect(after.refunds - before.refunds).toBe(900000);
    await expect(admin.page.getByTestId("report-tickets")).toContainText("باز");
  });
});
