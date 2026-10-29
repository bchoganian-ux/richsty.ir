import { expect, test, type Page } from "@playwright/test";
import { ADMIN, STYLIST } from "./global-setup";

async function login(page: Page, phone: string, password: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("شماره موبایل").fill(phone);
  await page.getByLabel("رمز عبور").fill(password);
  await page.getByRole("button", { name: "ورود" }).click();
}

test("guest header shows login and register", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("auth-guest")).toBeVisible();
  await expect(page.getByTestId("auth-user")).toHaveCount(0);
});

test("register -> customer dashboard -> header shows user -> logout restores guest header", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("نام و نام خانوادگی").fill("سارا تست");
  await page.getByLabel("شماره موبایل").fill("۰۹۱۲۳۴۵۶۷۸۹");
  await page.getByLabel(/رمز عبور/).fill("customer-password");
  await page.getByRole("button", { name: "ثبت‌نام" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByTestId("user-name")).toHaveText("سارا تست");
  await expect(page.getByTestId("auth-guest")).toHaveCount(0);
  await expect(page.getByTestId("dashboard-link")).toHaveAttribute("href", "/account");

  // Logged-in users are sent away from login/register.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/account$/);

  // A customer must not reach admin or stylist dashboards.
  await page.goto("/admin");
  await expect(page.getByTestId("forbidden")).toBeVisible();
  await expect(page.getByTestId("dashboard-title")).toHaveCount(0);
  await page.goto("/stylist");
  await expect(page.getByTestId("forbidden")).toBeVisible();

  await page.getByTestId("logout").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("auth-guest")).toBeVisible();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
});

test("duplicate phone is rejected", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("نام و نام خانوادگی").fill("تکراری");
  await page.getByLabel("شماره موبایل").fill(ADMIN.phone);
  await page.getByLabel(/رمز عبور/).fill("another-password");
  await page.getByRole("button", { name: "ثبت‌نام" }).click();
  await expect(page.getByText("این شماره قبلاً ثبت شده است")).toBeVisible();
});

test("wrong password shows a generic error", async ({ page }) => {
  await login(page, ADMIN.phone, "wrong-password-x");
  await expect(page.getByText("شماره موبایل یا رمز عبور اشتباه است")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("guest is redirected to login for protected pages", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
});

test("admin lands on admin dashboard; open redirect is blocked", async ({ page }) => {
  await login(page, ADMIN.phone, ADMIN.password, "//evil.example");
  await expect(page).toHaveURL(/localhost:3100\/admin$/);
  await expect(page.getByTestId("dashboard-title")).toHaveText("پنل مدیریت");
  await page.goto("/account");
  await expect(page.getByTestId("forbidden")).toBeVisible();
});

test("stylist lands on stylist dashboard and cannot open admin", async ({ page }) => {
  await login(page, STYLIST.phone, STYLIST.password);
  await expect(page).toHaveURL(/\/stylist$/);
  await page.goto("/admin");
  await expect(page.getByTestId("forbidden")).toBeVisible();
});

test("session cookie is httpOnly and SameSite=Lax", async ({ page, context }) => {
  await login(page, STYLIST.phone, STYLIST.password);
  await expect(page).toHaveURL(/\/stylist$/);
  const c = (await context.cookies()).find((x) => x.name === "rs_session");
  expect(c?.httpOnly).toBe(true);
  expect(c?.sameSite).toBe("Lax");
});

test("security headers are sent", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["x-powered-by"]).toBeUndefined();
});

test("unknown page shows the custom 404", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("صفحه پیدا نشد")).toBeVisible();
});
