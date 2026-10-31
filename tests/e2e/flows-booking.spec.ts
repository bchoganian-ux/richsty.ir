import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN, CUSTOMER, CUSTOMER2, STYLIST, STYLIST2 } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

// Runs after catalog.spec (which checks the empty catalog first).
const SLUG = "e2e-booking";
const DAY = 86_400_000;
const tehranDay = (offsetDays: number) => new Date(Date.now() + 210 * 60_000 + offsetDays * DAY).toISOString().slice(0, 10);
const png = (color: string) => sharp({ create: { width: 300, height: 300, channels: 3, background: color } }).png().toBuffer();

test.beforeAll(async () => {
  await clearRateLimits();
  const db = testDb();
  const stylist = await db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } });
  // Idempotent: a worker restart after a failure runs this again.
  const service = await db.service.upsert({ where: { slug: SLUG }, update: {}, create: { name: "رزرو آزمایشی", slug: SLUG, priceRials: 2000000n, durationMin: 60 } });
  await db.stylistService.createMany({ data: [{ stylistId: stylist.id, serviceId: service.id }], skipDuplicates: true });
  await db.stylistWorkingHours.deleteMany({ where: { stylistId: stylist.id } });
  await db.stylistWorkingHours.createMany({ data: Array.from({ length: 7 }, (_, weekday) => ({ stylistId: stylist.id, weekday, startMin: 9 * 60, endMin: 21 * 60 })) });
  await db.$disconnect();
});

/** Customer books the e2e service with the stylist, `days` ahead, picking slot number `slot`. Returns the booking id. */
async function book(page: Page, days: number, slot: number, note = "") {
  await page.goto(`/services/${SLUG}`);
  await page.getByTestId("book-button").click();
  await expect(page).toHaveURL(new RegExp(`/book\\?service=${SLUG}$`));
  await page.getByTestId("stylist-list").getByRole("link").first().click();
  await page.locator(`[data-date="${tehranDay(days)}"]`).click();
  await page.getByTestId("slot-list").locator("label").nth(slot).click();
  if (note) await page.getByLabel("یادداشت برای آرایشگر (اختیاری)").fill(note);
  await page.getByRole("button", { name: "ثبت رزرو" }).click();
  await expect(page).toHaveURL(/\/account\/bookings\/[a-z0-9]+$/);
  return page.url().split("/").pop()!;
}

async function moveBooking(id: string, startsInMs: number) {
  const db = testDb();
  const startsAt = new Date(Date.now() + startsInMs);
  await db.booking.update({ where: { id }, data: { startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60_000) } });
  await db.$disconnect();
}

const status = (page: Page) => page.getByTestId("booking-detail").getByTestId("booking-status");

test.describe("booking flows", () => {
  test.describe.configure({ mode: "serial" });
  let customer: { context: BrowserContext; page: Page };
  let stylist: { context: BrowserContext; page: Page };
  let doneId = "";
  let photoUrl = "";

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    customer = await loggedInPage(browser, CUSTOMER);
    stylist = await loggedInPage(browser, STYLIST);
    for (const p of [customer.page, stylist.page]) p.on("dialog", (d) => d.accept());
  });
  test.afterAll(async () => {
    await customer.context.close();
    await stylist.context.close();
  });

  test("happy path: customer books → stylist accepts, marks arrival, adds after photo → customer confirms", async () => {
    const c = customer.page;
    const s = stylist.page;
    doneId = await book(c, 3, 0, "لطفاً کوتاه");
    await expect(status(c)).toHaveText("در انتظار تأیید آرایشگر");
    await expect(c.getByTestId("booking-price")).toHaveText("۲٬۰۰۰٬۰۰۰ ریال");

    await s.goto("/stylist/bookings");
    await s.getByTestId("booking-row").filter({ hasText: "رزرو آزمایشی" }).first().click();
    await expect(s).toHaveURL(new RegExp(`/stylist/bookings/${doneId}$`));
    await expect(s.getByText("لطفاً کوتاه")).toBeVisible();
    await s.getByTestId("transition-AWAITING_APPOINTMENT").getByRole("button", { name: "تأیید رزرو" }).click();
    await expect(status(s)).toHaveText("تأییدشده، در انتظار نوبت");

    // The appointment time arrives (moved to 30 minutes from now in the test DB).
    await moveBooking(doneId, 30 * 60_000);
    await s.reload();
    await s.getByTestId("transition-IN_PROGRESS").getByRole("button").click();
    await expect(status(s)).toHaveText("در حال انجام");

    await s.getByTestId("transition-AWAITING_FINAL_CONFIRMATION").getByRole("button").click();
    await expect(s.getByTestId("transition-AWAITING_FINAL_CONFIRMATION").getByText("ابتدا حداقل یک عکس «بعد» بارگذاری کنید.")).toBeVisible();
    const pf = s.getByTestId("photo-form-AFTER");
    await pf.getByLabel("عکس «بعد»").setInputFiles({ name: "after.png", mimeType: "image/png", buffer: await png("#704214") });
    await pf.getByLabel("متن جایگزین تصویر (alt)").fill("نتیجه کار");
    await pf.getByRole("button", { name: "افزودن عکس" }).click();
    await expect(s.getByTestId("photo-AFTER")).toHaveCount(1);
    await s.getByTestId("transition-AWAITING_FINAL_CONFIRMATION").getByRole("button").click();
    await expect(status(s)).toHaveText("در انتظار تأیید نهایی مشتری");

    await c.reload();
    const img = c.getByTestId("photo-AFTER");
    await expect(img).toBeVisible();
    photoUrl = (await img.getAttribute("src"))!.replace("?size=thumb", "");
    const res = await c.request.get(photoUrl);
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    await c.getByTestId("transition-COMPLETED").getByRole("button", { name: "تأیید نهایی" }).click();
    await expect(status(c)).toHaveText("انجام‌شده");
    await expect(c.getByTestId("booking-timeline").locator("li")).toHaveCount(5);
  });

  test("reject path: stylist must give a reason; the slot becomes free again", async () => {
    const c = customer.page;
    const s = stylist.page;
    const id = await book(c, 4, 2);
    const iso = await (async () => {
      const db = testDb();
      const b = await db.booking.findUniqueOrThrow({ where: { id } });
      await db.$disconnect();
      return b.startsAt.toISOString();
    })();
    await s.goto(`/stylist/bookings/${id}`);
    const rej = s.getByTestId("transition-REJECTED");
    await rej.getByRole("button", { name: "رد رزرو" }).click();
    await rej.getByLabel("دلیل").fill("آن روز در دسترس نیستم");
    await rej.getByRole("button", { name: "رد رزرو" }).click();
    await expect(status(s)).toHaveText("ردشده");
    await expect(s.getByTestId("booking-timeline")).toContainText("آن روز در دسترس نیستم");

    await c.goto(`/book?service=${SLUG}`);
    await c.getByTestId("stylist-list").getByRole("link").first().click();
    await c.locator(`[data-date="${tehranDay(4)}"]`).click();
    await expect(c.locator(`input[name="startsAt"][value="${iso}"]`)).toHaveCount(1);
  });

  test("cancel within the policy works; a late cancel is refused with a clear message", async () => {
    const c = customer.page;
    const id = await book(c, 5, 1);
    const cancel = c.getByTestId("transition-CANCELLED");
    await cancel.getByRole("button", { name: "لغو رزرو" }).click();
    await cancel.getByRole("button", { name: "لغو رزرو" }).click();
    await expect(status(c)).toHaveText("لغوشده");

    const late = await book(c, 6, 1);
    await moveBooking(late, 5 * 3_600_000); // 5 hours from now (< 24h)
    await c.reload();
    const lc = c.getByTestId("transition-CANCELLED");
    await lc.getByRole("button", { name: "لغو رزرو" }).click();
    await lc.getByRole("button", { name: "لغو رزرو" }).click();
    await expect(lc.getByText(/تا ۲۴ ساعت قبل از نوبت/)).toBeVisible();
    await expect(status(c)).toHaveText("در انتظار تأیید آرایشگر");
    expect(id).not.toBe(late);
  });

  test("IDOR: another stylist or customer cannot see the booking or its photo", async ({ browser }) => {
    for (const [user, path] of [
      [STYLIST2, `/stylist/bookings/${doneId}`],
      [CUSTOMER2, `/account/bookings/${doneId}`],
    ] as const) {
      const { context, page } = await loggedInPage(browser, user);
      const res = await page.goto(path);
      expect(res?.status()).toBe(404);
      await expect(page.getByTestId("booking-detail")).toHaveCount(0);
      expect((await page.request.get(photoUrl)).status()).toBe(404);
      expect((await page.request.get(`${photoUrl}?size=thumb`)).status()).toBe(404);
      await context.close();
    }
    const guest = await browser.newContext();
    expect((await guest.request.get(`http://localhost:3100${photoUrl}`)).status()).toBe(404);
    await guest.close();
  });

  test("other stylist does not see the booking in their list", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, STYLIST2);
    await page.goto("/stylist/bookings?scope=all");
    await expect(page.getByTestId("booking-empty")).toBeVisible();
    await context.close();
  });

  test("admin sees all bookings with filters and can cancel any with a reason", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, ADMIN);
    page.on("dialog", (d) => d.accept());
    await page.goto("/admin/bookings?status=COMPLETED");
    await expect(page.getByTestId("booking-row")).toHaveCount(1);
    await page.goto("/admin/bookings?status=PENDING_STYLIST_REVIEW");
    await page.getByTestId("booking-row").first().click();
    const cancel = page.getByTestId("transition-CANCELLED");
    await cancel.getByRole("button", { name: "لغو رزرو" }).click();
    await cancel.getByLabel("توضیح (اختیاری)").fill("لغو توسط مدیر");
    await cancel.getByRole("button", { name: "لغو رزرو" }).click();
    await expect(status(page)).toHaveText("لغوشده");
    await page.goto(`/admin/bookings/${doneId}`);
    await page.getByTestId("payment-form").getByLabel(/ثبت پرداخت حضوری/).fill("نقدی در سالن");
    await page.getByTestId("payment-form").getByRole("button").click();
    await expect(page.getByTestId("booking-detail")).toContainText("پرداخت: پرداخت‌شده");
    await expect(page.getByTestId("payment-form")).toHaveCount(0);
    await context.close();
  });

  test("stylist edits weekly hours; the change shows up in the slots", async () => {
    const s = stylist.page;
    await s.goto("/stylist/schedule");
    const day = s.getByTestId("schedule-form");
    for (const name of ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"]) {
      await day.getByLabel(`${name} کاری 1 شروع`, { exact: true }).fill("10:00");
      await day.getByLabel(`${name} کاری 1 پایان`, { exact: true }).fill("12:00");
    }
    await s.getByRole("button", { name: "ذخیره برنامه هفتگی" }).click();
    await expect(s.getByText("برنامه هفتگی ذخیره شد.")).toBeVisible();
    const c = customer.page;
    await c.goto(`/book?service=${SLUG}`);
    await c.getByTestId("stylist-list").getByRole("link").first().click();
    await c.locator(`[data-date="${tehranDay(10)}"]`).click();
    await expect(c.locator(`[data-date="${tehranDay(10)}"]`)).toHaveAttribute("aria-current", "date");
    await expect(c.getByTestId("slot-list").locator("label").first()).toBeVisible();
    const labels = await c.getByTestId("slot-list").locator("label").allTextContents();
    expect(labels[0].trim()).toBe("۱۰:۰۰");
    expect(labels.at(-1)!.trim()).toBe("۱۱:۰۰"); // 60-min service must end by 12:00
  });
});

test("guest is sent to login from /book and booking pages; stylists cannot book", async ({ browser, page }) => {
  await page.goto(`/book?service=${SLUG}`);
  await expect(page).toHaveURL(/\/login\?next=%2Fbook%3Fservice%3De2e-booking$/);
  for (const p of ["/account/bookings", "/stylist/bookings", "/admin/bookings", "/stylist/schedule", "/admin/schedules", "/admin/booking-settings"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/login\?next=/);
  }
  const { context, page: sp } = await loggedInPage(browser, STYLIST2);
  await sp.goto(`/book?service=${SLUG}`);
  await expect(sp.getByTestId("forbidden")).toBeVisible();
  for (const p of ["/admin/bookings", "/admin/schedules", "/admin/booking-settings"]) {
    await sp.goto(p);
    await expect(sp.getByTestId("forbidden")).toBeVisible();
  }
  await context.close();
});
