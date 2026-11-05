import { expect, test } from "@playwright/test";
import { ADMIN, CUSTOMER, SENIOR, STYLIST, STYLIST2 } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

// «آرایشگر ارشد»: read-only views of all bookings, schedules, orders and finance, plus his own bookings
// kept separate («رزرو تایم‌های من»). Normal stylists, customers and admins cannot open the senior area.

const SENIOR_PAGES = ["/stylist/senior", "/stylist/senior/bookings", "/stylist/senior/schedules", "/stylist/senior/orders", "/stylist/senior/finance"];
let otherBookingId = "";

test.beforeAll(async () => {
  await clearRateLimits();
  const db = testDb();
  const [c, s, sen] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { phone: CUSTOMER.phone } }),
    db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } }),
    db.user.findUniqueOrThrow({ where: { phone: SENIOR.phone } }),
  ]);
  const start = new Date(Date.now() + 6 * 86_400_000);
  otherBookingId = (await db.booking.create({ data: { customerId: c.id, stylistId: s.id, itemName: "نوبت آرایشگر دیگر", startsAt: start, endsAt: new Date(start.getTime() + 3_600_000), durationMin: 60, priceRials: 1000000n, status: "AWAITING_APPOINTMENT" } })).id;
  const own = new Date(Date.now() + 7 * 86_400_000);
  await db.booking.create({ data: { customerId: c.id, stylistId: sen.id, itemName: "نوبت خود ارشد", startsAt: own, endsAt: new Date(own.getTime() + 3_600_000), durationMin: 60, priceRials: 1000000n, status: "AWAITING_APPOINTMENT" } });
  await db.stylistRecurringBlock.create({ data: { stylistId: s.id, kind: "WEEKLY", startMin: 600, endMin: 720, weekdays: 1, note: "یادداشت خصوصی آرایشگر" } });
  await db.$disconnect();
});

test("senior sees the senior menu, every senior page, other stylists' bookings (no phone) and schedules (no private note)", async ({ browser }) => {
  const { context, page } = await loggedInPage(browser, SENIOR);
  await page.goto("/stylist");
  const nav = page.getByTestId("dashboard-nav");
  await expect(nav.getByRole("link", { name: "رزرو تایم‌های من" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "حسابداری" })).toBeVisible();
  for (const p of SENIOR_PAGES) {
    const r = await page.goto(p);
    expect(r?.status(), p).toBe(200);
    await expect(page.getByTestId("senior-readonly")).toBeVisible();
  }
  await page.goto("/stylist/senior/bookings");
  await page.getByTestId("booking-row").filter({ hasText: "نوبت آرایشگر دیگر" }).click();
  await expect(page).toHaveURL(new RegExp(`/stylist/senior/bookings/${otherBookingId}$`));
  await expect(page.getByTestId("senior-booking")).toContainText("آرایشگر تست");
  expect(await page.content()).not.toContain(CUSTOMER.phone);
  // Read-only: no status buttons or payment forms.
  await expect(page.locator('[data-testid^="transition-"]')).toHaveCount(0);

  await page.goto("/stylist/senior/schedules");
  await page.getByTestId("stylist-picker").getByRole("link", { name: "آرایشگر تست" }).click();
  await expect(page.getByTestId("senior-unavailability")).toContainText("هر هفته شنبه");
  expect(await page.content()).not.toContain("یادداشت خصوصی آرایشگر");

  await page.goto("/stylist/senior/finance");
  await expect(page.getByTestId("reconcile-ok")).toBeVisible();
  await expect(page.getByText("برگشت این تراکنش")).toHaveCount(0);

  // «رزرو تایم‌های من» = only his own bookings; the normal stylist page for someone else's booking stays 404.
  await page.goto("/stylist/bookings");
  await expect(page.getByTestId("booking-row").filter({ hasText: "نوبت خود ارشد" })).toHaveCount(1);
  await expect(page.getByTestId("booking-row").filter({ hasText: "نوبت آرایشگر دیگر" })).toHaveCount(0);
  expect((await page.goto(`/stylist/bookings/${otherBookingId}`))?.status()).toBe(404);
  // No admin area either.
  expect((await page.goto("/admin/finance"))?.status()).toBe(403);
  await context.close();
});

test("normal stylists, customers and admins get 403 on the senior area; guests go to login", async ({ browser }) => {
  for (const user of [STYLIST, CUSTOMER, ADMIN]) {
    const { context, page } = await loggedInPage(browser, user);
    for (const p of [...SENIOR_PAGES, `/stylist/senior/bookings/${otherBookingId}`]) expect((await page.goto(p))?.status(), `${user.phone} ${p}`).toBe(403);
    if (user === STYLIST) await expect(page.getByTestId("dashboard-nav").getByRole("link", { name: "حسابداری" })).toHaveCount(0);
    await context.close();
  }
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto("/stylist/senior/finance");
  await expect(g).toHaveURL(/\/login\?next=%2Fstylist%2Fsenior%2Ffinance/);
  await guest.close();
});

test("admin turns senior on and off for a stylist (audited); access follows at once", async ({ browser }) => {
  const db = testDb();
  const s2 = await db.user.findUniqueOrThrow({ where: { phone: STYLIST2.phone } });
  const admin = await loggedInPage(browser, ADMIN);
  admin.page.on("dialog", (d) => d.accept());
  const stylist2 = await loggedInPage(browser, STYLIST2);
  expect((await stylist2.page.goto("/stylist/senior"))?.status()).toBe(403);

  await admin.page.goto(`/admin/users/${s2.id}`);
  await admin.page.getByTestId("senior-form").getByRole("button", { name: "تبدیل به آرایشگر ارشد" }).click();
  await expect(admin.page.getByText("این آرایشگر، آرایشگر ارشد شد.")).toBeVisible();
  expect((await stylist2.page.goto("/stylist/senior"))?.status()).toBe(200);

  await admin.page.getByTestId("senior-form").getByRole("button", { name: "برداشتن دسترسی آرایشگر ارشد" }).click();
  await expect(admin.page.getByText("دسترسی آرایشگر ارشد برداشته شد.")).toBeVisible();
  expect((await stylist2.page.goto("/stylist/senior"))?.status()).toBe(403);
  expect(await db.auditLog.count({ where: { action: "user.senior_changed", targetId: s2.id } })).toBe(2);
  await db.$disconnect();
  await admin.context.close();
  await stylist2.context.close();
});
