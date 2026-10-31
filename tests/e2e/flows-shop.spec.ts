import { expect, test, type Page } from "@playwright/test";
import { ADMIN, CUSTOMER, CUSTOMER2, STYLIST } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

const SLUG = "e2e-shop";

async function stock() {
  const db = testDb();
  const p = await db.product.findUniqueOrThrow({ where: { slug: SLUG } });
  await db.$disconnect();
  return p.stock;
}

test.beforeAll(async () => {
  await clearRateLimits();
  const db = testDb();
  await db.product.upsert({ where: { slug: SLUG }, update: {}, create: { name: "روغن مو آزمایشی", slug: SLUG, priceRials: 750000n, stock: 2 } });
  await db.$disconnect();
});

async function buyOne(page: Page) {
  await page.goto(`/shop/${SLUG}`);
  await page.getByTestId("add-to-cart").getByRole("button", { name: "افزودن به سبد" }).click();
  await expect(page.getByText("به سبد خرید اضافه شد.")).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByTestId("cart-total")).toHaveText("۷۵۰٬۰۰۰ ریال");
  await page.getByRole("button", { name: "ثبت سفارش" }).click();
  await expect(page).toHaveURL(/\/account\/orders\/[a-z0-9]+$/);
  return page.url().split("/").pop()!;
}

test("guest sees a login button instead of add-to-cart; /cart needs login", async ({ page }) => {
  await page.goto(`/shop/${SLUG}`);
  await expect(page.getByRole("link", { name: "برای خرید وارد شوید" })).toBeVisible();
  await expect(page.getByTestId("add-to-cart")).toHaveCount(0);
  await page.goto("/cart");
  await expect(page).toHaveURL(/\/login\?next=%2Fcart$/);
});

test.describe("shop order flow", () => {
  test.describe.configure({ mode: "serial" });
  let orderId = "";

  test("customer adds to cart and checks out; stock is reserved; delivery needs an address", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, CUSTOMER);
    await page.goto(`/shop/${SLUG}`);
    await page.getByTestId("add-to-cart").getByRole("button", { name: "افزودن به سبد" }).click();
    await expect(page.getByText("به سبد خرید اضافه شد.")).toBeVisible();
    await page.goto("/cart");
    await page.getByLabel("ارسال به آدرس").check();
    await page.getByRole("button", { name: "ثبت سفارش" }).click();
    await expect(page.getByLabel("آدرس کامل")).toHaveAttribute("aria-invalid", "true");
    await page.getByLabel("تحویل حضوری در سالن").check();
    await page.getByRole("button", { name: "ثبت سفارش" }).click();
    await expect(page).toHaveURL(/\/account\/orders\/[a-z0-9]+$/);
    orderId = page.url().split("/").pop()!;
    await expect(page.getByTestId("order-detail").getByTestId("order-status")).toHaveText("در انتظار پرداخت");
    await expect(page.getByTestId("order-total")).toHaveText("۷۵۰٬۰۰۰ ریال");
    expect(await stock()).toBe(1);
    await page.goto("/cart");
    await expect(page.getByTestId("cart-empty")).toBeVisible();
    await page.goto("/account/orders");
    await expect(page.locator(`a[href="/account/orders/${orderId}"]`)).toHaveCount(1);
    await context.close();
  });

  test("IDOR: another customer cannot see the order; stylists cannot shop or manage orders", async ({ browser }) => {
    const c2 = await loggedInPage(browser, CUSTOMER2);
    expect((await c2.page.goto(`/account/orders/${orderId}`))?.status()).toBe(404);
    await c2.page.goto("/account/orders");
    await expect(c2.page.getByTestId("orders-empty")).toBeVisible();
    await c2.context.close();
    const s = await loggedInPage(browser, STYLIST);
    await s.page.goto("/cart");
    await expect(s.page.getByTestId("forbidden")).toBeVisible();
    for (const p of ["/admin/orders", `/admin/orders/${orderId}`, `/account/orders/${orderId}`]) {
      await s.page.goto(p);
      await expect(s.page.getByTestId("forbidden")).toBeVisible();
    }
    await s.context.close();
  });

  test("admin records payment and moves the order to delivered; customer can follow it", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, ADMIN);
    await page.goto("/admin/orders?status=PENDING_PAYMENT");
    await page.getByTestId("order-row").first().click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${orderId}$`));
    const paid = page.getByTestId("order-transition-PAID");
    await paid.getByRole("button", { name: "ثبت پرداخت (دستی)" }).click();
    await paid.getByRole("button", { name: "ثبت پرداخت (دستی)" }).click();
    await expect(paid.getByText("دلیل را وارد کنید.")).toBeVisible(); // reason required for manual payments
    await paid.getByLabel("دلیل").fill("پرداخت نقدی در سالن");
    await paid.getByRole("button", { name: "ثبت پرداخت (دستی)" }).click();
    await expect(page.getByTestId("order-detail").getByTestId("order-status")).toHaveText("پرداخت‌شده");
    for (const [to, label, status] of [
      ["PROCESSING", "شروع آماده‌سازی", "در حال آماده‌سازی"],
      ["READY_FOR_PICKUP", "آماده تحویل در سالن", "آماده تحویل در سالن"],
      ["DELIVERED", "ثبت تحویل", "تحویل‌شده"],
    ] as const) {
      const box = page.getByTestId(`order-transition-${to}`);
      await box.getByRole("button", { name: label }).click();
      await box.getByRole("button", { name: label }).click();
      await expect(page.getByTestId("order-detail").getByTestId("order-status")).toHaveText(status);
    }
    await expect(page.getByTestId("order-transition-SHIPPED")).toHaveCount(0); // pickup order
    await context.close();

    const c = await loggedInPage(browser, CUSTOMER);
    await c.page.goto(`/account/orders/${orderId}`);
    await expect(c.page.getByTestId("order-detail").getByTestId("order-status")).toHaveText("تحویل‌شده");
    await expect(c.page.getByTestId("order-timeline").locator("li")).toHaveCount(5);
    await expect(c.page.getByTestId("order-actions").getByRole("button")).toHaveCount(0);
    await c.context.close();
  });

  test("customer cancels an unpaid order and the stock comes back", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, CUSTOMER);
    page.on("dialog", (d) => d.accept());
    const id = await buyOne(page);
    expect(await stock()).toBe(0);
    await page.goto(`/shop/${SLUG}`);
    await expect(page.getByTestId("product-buy")).toContainText("ناموجود");
    await expect(page.getByTestId("add-to-cart")).toHaveCount(0);
    await page.goto(`/account/orders/${id}`);
    await page.getByTestId("order-transition-CANCELLED").getByRole("button", { name: "لغو سفارش" }).click();
    await expect(page.getByTestId("order-detail").getByTestId("order-status")).toHaveText("لغوشده");
    expect(await stock()).toBe(1);
    await context.close();
  });
});
