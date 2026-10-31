import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN, CUSTOMER, CUSTOMER2, STYLIST, STYLIST2 } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

const png = () => sharp({ create: { width: 200, height: 200, channels: 3, background: "#7a4b2a" } }).png().toBuffer();
let bookingId = "";
let otherOrderId = "";

test.beforeAll(async () => {
  await clearRateLimits();
  const db = testDb();
  const [c, c2, s] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { phone: CUSTOMER.phone } }),
    db.user.findUniqueOrThrow({ where: { phone: CUSTOMER2.phone } }),
    db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } }),
  ]);
  const start = new Date(Date.now() + 7 * 86_400_000);
  bookingId = (await db.booking.create({ data: { customerId: c.id, stylistId: s.id, itemName: "نوبت پشتیبانی آزمایشی", startsAt: start, endsAt: new Date(start.getTime() + 3_600_000), durationMin: 60, priceRials: 900000n, status: "AWAITING_APPOINTMENT" } })).id;
  otherOrderId = (await db.order.create({ data: { customerId: c2.id, status: "PENDING_PAYMENT", fulfillment: "PICKUP", contactPhone: "09120000000", subtotalRials: 1n, totalRials: 1n } })).id;
  await db.ticketCategory.create({ data: { name: "مشکل نوبت" } });
  await db.$disconnect();
});

const status = (page: Page) => page.getByTestId("ticket-meta").locator("strong");

test.describe("support tickets + notifications", () => {
  test.describe.configure({ mode: "serial" });
  let customer: { context: BrowserContext; page: Page };
  let ticketId = "";
  let attachmentUrl = "";

  test.beforeAll(async ({ browser }) => {
    customer = await loggedInPage(browser, CUSTOMER);
    customer.page.on("dialog", (d) => d.accept());
  });
  test.afterAll(async () => {
    await customer.context.close();
  });

  test("customer opens a ticket on their own booking (with an image)", async () => {
    const p = customer.page;
    await p.goto(`/account/bookings/${bookingId}`);
    await p.getByTestId("ticket-about-booking").click();
    await expect(p.getByLabel("مرتبط با")).toHaveValue(`booking:${bookingId}`);
    await p.getByLabel("موضوع").fill("سؤال درباره نوبت هفته بعد");
    await p.getByLabel("دسته").selectOption({ label: "مشکل نوبت" });
    await p.getByLabel("توضیح").fill("آیا می‌توانم کمی دیرتر بیایم؟");
    await p.getByLabel(/تصویر پیوست/).setInputFiles({ name: "hair.png", mimeType: "image/png", buffer: await png() });
    await p.getByRole("button", { name: "ثبت تیکت" }).click();
    await expect(p).toHaveURL(/\/account\/tickets\/(?!new$)[a-z0-9]+$/);
    ticketId = p.url().split("/").pop()!;
    await expect(status(p)).toHaveText("باز");
    const img = p.getByTestId("ticket-description").getByTestId("ticket-attachment");
    attachmentUrl = (await img.getAttribute("src"))!.replace("?size=thumb", "");
    expect((await p.request.get(attachmentUrl)).status()).toBe(200);
  });

  test("the booking's stylist gets a notification, replies and adds an internal note", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, STYLIST);
    await expect(page.getByTestId("notification-count")).toBeVisible();
    await page.goto("/stylist/tickets");
    await page.getByTestId("ticket-row").filter({ hasText: "سؤال درباره نوبت هفته بعد" }).click();
    await expect(page).toHaveURL(new RegExp(`/stylist/tickets/${ticketId}$`));
    const reply = page.getByTestId("reply-form");
    await reply.getByLabel("پیام").fill("بله، تا ۱۵ دقیقه مشکلی نیست.");
    await reply.getByRole("button", { name: "ارسال" }).click();
    await expect(page.getByTestId("ticket-message").filter({ hasText: "تا ۱۵ دقیقه" })).toBeVisible();
    await expect(status(page)).toHaveText("در انتظار پاسخ مشتری");
    await reply.getByLabel("پیام").fill("یادداشت داخلی: نوبت بعدی خالی است");
    await reply.getByLabel(/یادداشت داخلی/).check();
    await reply.getByRole("button", { name: "ارسال" }).click();
    await expect(page.getByTestId("internal-note")).toHaveCount(1);
    await context.close();
  });

  test("customer sees the reply via the bell and notifications page, but not the internal note", async () => {
    const p = customer.page;
    await p.goto("/account");
    await expect(p.getByTestId("notification-count")).toBeVisible();
    await p.getByTestId("notification-bell").click();
    await expect(p).toHaveURL(/\/notifications$/);
    const row = p.getByTestId("notification-row").filter({ hasText: "پاسخ جدید به تیکت شما" });
    await row.getByRole("button", { name: "مشاهده" }).click();
    await expect(p).toHaveURL(new RegExp(`/account/tickets/${ticketId}$`));
    await expect(p.getByTestId("ticket-message").filter({ hasText: "تا ۱۵ دقیقه" })).toBeVisible();
    await expect(p.getByTestId("internal-note")).toHaveCount(0);
    expect(await p.content()).not.toContain("یادداشت داخلی: نوبت بعدی خالی است");
    await p.goto("/notifications");
    await expect(p.getByTestId("notification-row").filter({ hasText: "پاسخ جدید به تیکت شما" })).not.toHaveAttribute("data-unread", "1");
  });

  test("IDOR: other customers/stylists cannot see the ticket or its attachment; customers cannot attach someone else's order", async ({ browser }) => {
    for (const [user, path] of [
      [CUSTOMER2, `/account/tickets/${ticketId}`],
      [STYLIST2, `/stylist/tickets/${ticketId}`],
    ] as const) {
      const { context, page } = await loggedInPage(browser, user);
      expect((await page.goto(path))?.status()).toBe(404);
      expect((await page.request.get(attachmentUrl)).status()).toBe(404);
      await context.close();
    }
    const p = customer.page;
    await p.goto("/account/tickets/new");
    // Forge the related id in the form (the page only lists the customer's own orders).
    await p.locator("#t-related").evaluate((el, v) => {
      const o = document.createElement("option");
      o.value = v;
      el.appendChild(o);
      (el as HTMLSelectElement).value = v;
    }, `order:${otherOrderId}`);
    await p.getByLabel("موضوع").fill("تیکت روی سفارش دیگری");
    await p.getByLabel("توضیح").fill("این نباید ثبت شود چون سفارش مال من نیست.");
    await p.getByRole("button", { name: "ثبت تیکت" }).click();
    await expect(p.getByText("سفارش پیدا نشد.")).toBeVisible();
    await expect(p).toHaveURL(/\/account\/tickets\/new$/);
  });

  test("general ticket goes to the admin queue; admin assigns, closes and archives; archived is read-only", async ({ browser }) => {
    const p = customer.page;
    await p.goto("/account/tickets/new");
    await p.getByLabel("موضوع").fill("سؤال عمومی درباره قیمت‌ها");
    await p.getByLabel("توضیح").fill("لیست قیمت خدمات رنگ کجاست؟");
    await p.getByRole("button", { name: "ثبت تیکت" }).click();
    await expect(p).toHaveURL(/\/account\/tickets\/(?!new$)[a-z0-9]+$/);
    const generalId = p.url().split("/").pop()!;

    const { context, page } = await loggedInPage(browser, ADMIN);
    page.on("dialog", (d) => d.accept());
    await page.goto("/notifications");
    await expect(page.getByTestId("notification-row").filter({ hasText: "سؤال عمومی درباره قیمت‌ها" })).toBeVisible();
    await page.goto("/admin/tickets?queue=admin");
    await page.getByTestId("ticket-row").filter({ hasText: "سؤال عمومی درباره قیمت‌ها" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/tickets/${generalId}$`));
    const admin = page.getByTestId("ticket-admin-form");
    await admin.getByLabel("مسئول").selectOption({ label: "مدیر تست" });
    await admin.getByLabel("اولویت").selectOption("URGENT");
    await admin.getByRole("button", { name: "ذخیره" }).click();
    await expect(admin.getByText("ذخیره شد.")).toBeVisible();
    await page.getByTestId("reply-form").getByLabel("پیام").fill("لیست قیمت در صفحه خدمات است.");
    await page.getByTestId("reply-form").getByRole("button", { name: "ارسال" }).click();
    await expect(status(page)).toHaveText("در انتظار پاسخ مشتری");
    await page.getByTestId("ticket-status-CLOSED").getByRole("button").click();
    await expect(status(page)).toHaveText("بسته‌شده");
    await page.getByTestId("ticket-status-ARCHIVED").getByRole("button").click();
    await expect(status(page)).toHaveText("بایگانی‌شده");
    await page.goto("/admin/tickets");
    await expect(page.getByTestId("ticket-row").filter({ hasText: "سؤال عمومی درباره قیمت‌ها" })).toHaveCount(0); // archived hidden by default
    await page.goto("/admin/tickets?status=ARCHIVED");
    await expect(page.getByTestId("ticket-row").filter({ hasText: "سؤال عمومی درباره قیمت‌ها" })).toHaveCount(1); // kept, not deleted
    await context.close();

    await p.goto(`/account/tickets/${generalId}`);
    await expect(p.getByTestId("reply-form")).toHaveCount(0);
    await expect(p.getByTestId("ticket-status-OPEN")).toHaveCount(0);
  });

  test("customer closes and reopens their own ticket", async () => {
    const p = customer.page;
    await p.goto(`/account/tickets/${ticketId}`);
    await p.getByTestId("ticket-status-CLOSED").getByRole("button").click();
    await expect(status(p)).toHaveText("بسته‌شده");
    await p.getByTestId("ticket-status-OPEN").getByRole("button").click();
    await expect(status(p)).toHaveText("باز");
  });
});

test("booking status change notifies the customer (bell count)", async ({ browser }) => {
  const s = await loggedInPage(browser, STYLIST);
  s.page.on("dialog", (d) => d.accept());
  const db = testDb();
  const c = await db.user.findUniqueOrThrow({ where: { phone: CUSTOMER2.phone } });
  const st = await db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } });
  const start = new Date(Date.now() + 9 * 86_400_000);
  const b = await db.booking.create({ data: { customerId: c.id, stylistId: st.id, itemName: "نوبت اعلان آزمایشی", startsAt: start, endsAt: new Date(start.getTime() + 3_600_000), durationMin: 60, priceRials: 1n, status: "PENDING_STYLIST_REVIEW" } });
  await db.notification.updateMany({ where: { userId: c.id }, data: { readAt: new Date() } });
  await db.$disconnect();
  await s.page.goto(`/stylist/bookings/${b.id}`);
  await s.page.getByTestId("transition-AWAITING_APPOINTMENT").getByRole("button").click();
  await expect(s.page.getByTestId("booking-detail").getByTestId("booking-status")).toHaveText("تأییدشده، در انتظار نوبت");
  await s.context.close();
  const c2 = await loggedInPage(browser, CUSTOMER2);
  await expect(c2.page.getByTestId("notification-count")).toHaveText("۱");
  await c2.context.close();
});
