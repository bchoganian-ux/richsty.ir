import { expect, test, type Page } from "@playwright/test";
import { ADMIN, CUSTOMER, CUSTOMER2, STYLIST, STYLIST2 } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

// Online payments with the FAKE gateway (enabled only because the e2e server uses the *_test DB).
const SLUG = "e2e-pay";

test.beforeAll(async () => {
  await clearRateLimits();
  const db = testDb();
  await db.product.upsert({ where: { slug: SLUG }, update: { stock: 50 }, create: { name: "کرم آزمایشی پرداخت", slug: SLUG, priceRials: 1200000n, stock: 50 } });
  await db.$disconnect();
});

async function newOrder(page: Page) {
  await page.goto(`/shop/${SLUG}`);
  await page.getByTestId("add-to-cart").getByRole("button", { name: "افزودن به سبد" }).click();
  await expect(page.getByText("به سبد خرید اضافه شد.")).toBeVisible();
  await page.goto("/cart");
  await page.getByRole("button", { name: "ثبت سفارش" }).click();
  await expect(page).toHaveURL(/\/account\/orders\/[a-z0-9]+$/);
  return page.url().split("/").pop()!;
}
const orderStatus = (page: Page) => page.getByTestId("order-detail").getByTestId("order-status");

test.describe("fake gateway flows", () => {
  test.describe.configure({ mode: "serial" });
  let paidOrder = "";

  test("customer pays a shop order online → verified server-side → PAID", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, CUSTOMER);
    paidOrder = await newOrder(page);
    await page.getByTestId("pay-online").getByRole("button", { name: "پرداخت آنلاین" }).click();
    await expect(page).toHaveURL(/\/payments\/fake\/FAKE-[a-f0-9]+$/);
    await expect(page.getByTestId("fake-gateway")).toContainText("۱٬۲۰۰٬۰۰۰ ریال");
    await page.getByRole("button", { name: "پرداخت موفق" }).click();
    await expect(page).toHaveURL(new RegExp(`/account/orders/${paidOrder}\\?payment=verified$`));
    await expect(orderStatus(page)).toHaveText("پرداخت‌شده");
    await expect(page.getByTestId("pay-online")).toHaveCount(0);
    await page.goto("/account/wallet");
    await expect(page.getByTestId("payment-row").first().getByTestId("payment-status")).toHaveText("تأییدشده");
    await context.close();
  });

  test("cancel at the gateway and a forged OK callback do not mark the order paid", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, CUSTOMER);
    const id = await newOrder(page);
    await page.getByTestId("pay-online").getByRole("button").click();
    await page.getByRole("button", { name: "انصراف" }).click();
    await expect(page).toHaveURL(new RegExp(`\\?payment=cancelled$`));
    await expect(page.getByText("پرداخت لغو شد.")).toBeVisible();
    await expect(orderStatus(page)).toHaveText("در انتظار پرداخت");

    // Start again, but do not pay; then forge the provider callback with status=OK.
    await page.getByTestId("pay-online").getByRole("button").click();
    await expect(page).toHaveURL(/\/payments\/fake\/FAKE-[a-f0-9]+$/);
    const authority = page.url().split("/").pop()!;
    await page.goto(`/payments/callback?authority=${authority}&status=OK`);
    await expect(page).toHaveURL(new RegExp(`/account/orders/${id}\\?payment=failed$`));
    await expect(orderStatus(page)).toHaveText("در انتظار پرداخت");
    // Unknown authorities and the fake page for them: nothing happens.
    expect((await page.request.get("/payments/fake/FAKE-000000000000000000000000")).status()).toBe(404);
    await context.close();
  });

  test("customer pays a booking online", async ({ browser }) => {
    const db = testDb();
    const [c, s] = await Promise.all([db.user.findUniqueOrThrow({ where: { phone: CUSTOMER.phone } }), db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } })]);
    const start = new Date(Date.now() + 5 * 86_400_000);
    const b = await db.booking.create({ data: { customerId: c.id, stylistId: s.id, itemName: "نوبت پرداخت آزمایشی", startsAt: start, endsAt: new Date(start.getTime() + 3_600_000), durationMin: 60, priceRials: 800000n, status: "AWAITING_APPOINTMENT" } });
    await db.$disconnect();
    const { context, page } = await loggedInPage(browser, CUSTOMER);
    await page.goto(`/account/bookings/${b.id}`);
    await page.getByTestId("pay-online").getByRole("button").click();
    await page.getByRole("button", { name: "پرداخت موفق" }).click();
    await expect(page).toHaveURL(new RegExp(`/account/bookings/${b.id}\\?payment=verified$`));
    await expect(page.getByTestId("booking-detail")).toContainText("پرداخت: پرداخت‌شده");
    await context.close();
  });

  test("admin refunds a paid order to the customer's wallet, once", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, ADMIN);
    page.on("dialog", (d) => d.accept());
    await page.goto(`/admin/orders/${paidOrder}`);
    const start = page.getByTestId("order-transition-REFUND_PENDING");
    await start.getByRole("button", { name: "لغو و بازپرداخت" }).click();
    await start.getByLabel("دلیل").fill("مشتری انصراف داد");
    await start.getByRole("button", { name: "لغو و بازپرداخت" }).click();
    await expect(orderStatus(page)).toHaveText("در انتظار بازپرداخت");
    const done = page.getByTestId("refund-complete");
    await done.getByLabel("روش بازپرداخت").selectOption("WALLET");
    await done.getByRole("button", { name: "ثبت بازپرداخت" }).click();
    await expect(orderStatus(page)).toHaveText("بازپرداخت‌شده");
    await expect(page.getByTestId("refund-complete")).toHaveCount(0);
    await context.close();

    const c = await loggedInPage(browser, CUSTOMER);
    await c.page.goto("/account/wallet");
    await expect(c.page.getByTestId("balance-value")).toHaveText("۱٬۲۰۰٬۰۰۰ ریال");
    await expect(c.page.getByTestId("entry-row")).toHaveCount(1);
    await c.context.close();
  });

  test("settlement after setting a commission; stylists see only their own", async ({ browser }) => {
    const db = testDb();
    const [c, s] = await Promise.all([db.user.findUniqueOrThrow({ where: { phone: CUSTOMER.phone } }), db.user.findUniqueOrThrow({ where: { phone: STYLIST.phone } })]);
    const start = new Date(Date.now() - 2 * 86_400_000);
    const b = await db.booking.create({ data: { customerId: c.id, stylistId: s.id, itemName: "نوبت تسویه آزمایشی", startsAt: start, endsAt: new Date(start.getTime() + 3_600_000), durationMin: 60, priceRials: 1000000n, status: "COMPLETED" } });
    await db.$disconnect();

    const { context, page } = await loggedInPage(browser, ADMIN);
    await page.goto("/admin/finance/settings");
    await page.getByLabel(/سهم سالن از هر نوبت/).fill("30");
    await page.getByRole("button", { name: "ذخیره تنظیمات مالی" }).click();
    await expect(page.getByText("تنظیمات مالی ذخیره شد.")).toBeVisible();
    await page.goto(`/admin/bookings/${b.id}`);
    await page.getByTestId("payment-form").getByLabel(/ثبت پرداخت حضوری/).fill("کارت‌خوان سالن");
    await page.getByTestId("payment-form").getByRole("button").click();
    await expect(page.getByTestId("settlement-info")).toContainText("۷۰۰٬۰۰۰ ریال"); // settled automatically when paid
    await page.goto("/admin/finance");
    await expect(page.getByTestId("reconcile-ok")).toBeVisible();
    await page.goto("/admin/finance/ledger?type=SETTLEMENT");
    await expect(page.getByTestId("ledger-row")).toHaveCount(1);
    const csv = await page.request.get("/admin/finance/ledger/export?type=SETTLEMENT");
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(await csv.text()).toContain("SETTLEMENT");
    await context.close();

    const st = await loggedInPage(browser, STYLIST);
    await st.page.goto("/stylist/wallet");
    await expect(st.page.getByTestId("settlement-row")).toHaveCount(1);
    await expect(st.page.getByTestId("balance-value")).toHaveText("۷۰۰٬۰۰۰ ریال");
    await st.context.close();
    const st2 = await loggedInPage(browser, STYLIST2);
    await st2.page.goto("/stylist/wallet");
    await expect(st2.page.getByTestId("settlements-empty")).toBeVisible();
    await expect(st2.page.getByTestId("balance-value")).toHaveText("۰ ریال");
    await st2.context.close();
  });
});

test("customers see only their own wallet; finance admin pages and CSV are admin-only", async ({ browser }) => {
  const c2 = await loggedInPage(browser, CUSTOMER2);
  await c2.page.goto("/account/wallet");
  await expect(c2.page.getByTestId("balance-value")).toHaveText("۰ ریال");
  await expect(c2.page.getByTestId("entries-empty")).toBeVisible();
  for (const p of ["/admin/finance", "/admin/finance/ledger", "/admin/finance/settlements", "/admin/finance/adjustments", "/stylist/wallet"]) {
    await c2.page.goto(p);
    await expect(c2.page.getByTestId("forbidden")).toBeVisible();
  }
  expect((await c2.page.request.get("/admin/finance/ledger/export")).status()).toBe(404);
  await c2.context.close();
  const s = await loggedInPage(browser, STYLIST2);
  for (const p of ["/admin/finance", "/admin/finance/payments", "/account/wallet"]) {
    await s.page.goto(p);
    await expect(s.page.getByTestId("forbidden")).toBeVisible();
  }
  expect((await s.page.request.get("/admin/finance/ledger/export")).status()).toBe(404);
  await s.context.close();
});
