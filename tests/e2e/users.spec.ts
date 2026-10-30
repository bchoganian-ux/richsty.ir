import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";
import { ADMIN, ADMIN_2FA, CUSTOMER, VICTIM } from "./global-setup";
import { clearRateLimits, login, loggedInPage, testDb } from "./helpers";

const NEW_STYLIST = { name: "آرایشگر تازه", phone: "09129990010" };

test.beforeAll(async () => {
  await clearRateLimits();
});

async function logout(page: Page) {
  await page.getByTestId("logout").click();
  await expect(page.getByTestId("auth-guest")).toBeVisible();
}

test.describe("admin user management", () => {
  test.describe.configure({ mode: "serial" });
  let context: BrowserContext;
  let page: Page;
  let tempPassword = "";

  test.beforeAll(async ({ browser }) => {
    ({ context, page } = await loggedInPage(browser, ADMIN));
  });
  test.afterAll(async () => {
    await context.close();
  });

  test("admin creates a stylist; the temp password is shown once", async () => {
    await page.goto("/admin/users/new");
    const form = page.getByTestId("create-user-form");
    await form.getByLabel("نام و نام خانوادگی").fill(NEW_STYLIST.name);
    await form.getByLabel("شماره موبایل").fill(NEW_STYLIST.phone);
    await form.getByLabel("نقش").selectOption("STYLIST");
    await form.getByRole("button", { name: "ساخت حساب" }).click();
    const secret = page.getByTestId("temp-password").getByTestId("secret-value");
    await expect(secret).toBeVisible();
    tempPassword = (await secret.textContent())!.trim();
    expect(tempPassword).toMatch(/^[A-Za-z2-9]{14}$/);
    // Not shown again after leaving the page.
    await page.goto("/admin/users?q=" + encodeURIComponent(NEW_STYLIST.name));
    await expect(page.getByTestId("user-row")).toHaveCount(1);
    await expect(page.getByText(tempPassword)).toHaveCount(0);
  });

  test("stylist logs in with the temp password, must change it, then lands on /stylist", async ({ browser }) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await login(p, NEW_STYLIST.phone, tempPassword);
    await expect(p).toHaveURL(/\/change-password$/);
    await p.goto("/stylist");
    await expect(p).toHaveURL(/\/change-password$/); // blocked until changed
    await p.getByLabel("رمز موقت").fill(tempPassword);
    await p.getByLabel("رمز عبور جدید (حداقل ۱۰ کاراکتر)").fill("my-new-stylist-pass");
    await p.getByLabel("تکرار رمز عبور جدید").fill("my-new-stylist-pass");
    await p.getByRole("button", { name: "تغییر رمز عبور" }).click();
    await expect(p).toHaveURL(/\/stylist$/);
    await expect(p.getByTestId("dashboard-title")).toHaveText("داشبورد آرایشگر");
    await expect(p.getByTestId("dashboard-nav")).toBeVisible();
    await expect(p.getByTestId("empty-state").first()).toBeVisible();
    await ctx.close();
  });

  test("deactivated user is logged out at once", async ({ browser }) => {
    const { context: vctx, page: v } = await loggedInPage(browser, VICTIM);
    await expect(v).toHaveURL(/\/account$/);

    await page.goto("/admin/users?q=" + VICTIM.phone);
    await page.getByTestId("user-row").getByRole("link").click();
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("status-form").getByRole("button", { name: "غیرفعال کردن حساب" }).click();
    await expect(page.getByTestId("status-form").getByText("حساب غیرفعال شد", { exact: false })).toBeVisible();

    await v.goto("/account");
    await expect(v).toHaveURL(/\/login\?next=%2Faccount$/);
    await login(v, VICTIM.phone, VICTIM.password);
    await expect(v.getByText("شماره موبایل یا رمز عبور اشتباه است")).toBeVisible();
    await vctx.close();
  });

  test("admin cannot demote or deactivate themself", async () => {
    await page.goto("/admin/users?q=" + ADMIN.phone);
    await page.getByTestId("user-row").getByRole("link").click();
    await expect(page.getByText("نقش، وضعیت و رمز حساب خودتان از این بخش تغییر نمی‌کند", { exact: false })).toBeVisible();
    await expect(page.getByTestId("role-form")).toHaveCount(0);
    await expect(page.getByTestId("status-form")).toHaveCount(0);
  });

  test("metrics match the test database", async () => {
    const db = testDb();
    const alive = { deletedAt: null };
    const since = (d: number) => new Date(Date.now() - d * 86400000);
    const expected = {
      "m-total": await db.user.count({ where: alive }),
      "m-active": await db.user.count({ where: { ...alive, status: "ACTIVE" } }),
      "m-login30": await db.user.count({ where: { ...alive, lastLoginAt: { gte: since(30) } } }),
      "m-customers": await db.user.count({ where: { ...alive, role: "CUSTOMER" } }),
      "m-stylists": await db.user.count({ where: { ...alive, role: "STYLIST" } }),
      "m-admins": await db.user.count({ where: { ...alive, role: "SUPER_ADMIN" } }),
      "m-new7": await db.user.count({ where: { ...alive, createdAt: { gte: since(7) } } }),
    };
    await db.$disconnect();
    await page.goto("/admin");
    const fa = (n: number) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
    for (const [id, n] of Object.entries(expected)) await expect(page.getByTestId(id)).toHaveText(fa(n));
    expect(expected["m-active"]).toBeLessThan(expected["m-total"]); // the deactivated victim
  });

  test("audit viewer shows the user changes and filters by action", async () => {
    await page.goto("/admin/audit?action=user.");
    const rows = page.getByTestId("audit-row");
    await expect(rows.first()).toBeVisible();
    for (const action of ["user.created", "user.status_changed"]) await expect(rows.filter({ hasText: action }).first()).toBeVisible();
    await expect(rows.filter({ hasText: "auth.login" })).toHaveCount(0);
  });
});

test.describe("access control (incl. IDOR)", () => {
  test("customer and stylist get no access to user admin pages and see no other user's data", async ({ browser }) => {
    const db = testDb();
    const victim = await db.user.findUniqueOrThrow({ where: { phone: ADMIN.phone } });
    await db.$disconnect();
    for (const user of [CUSTOMER, { phone: NEW_STYLIST.phone, password: "my-new-stylist-pass" }]) {
      const { context, page } = await loggedInPage(browser, user);
      for (const path of ["/admin/users", "/admin/users/new", `/admin/users/${victim.id}`, "/admin/audit", "/admin/security", "/admin/profile"]) {
        await page.goto(path);
        await expect(page.getByTestId("forbidden")).toBeVisible();
        expect(await page.content()).not.toContain(ADMIN.phone);
      }
      await context.close();
    }
  });

  test("guest is redirected to login from user admin pages", async ({ page }) => {
    for (const path of ["/admin/users", "/admin/audit", "/admin/security", "/account/security", "/stylist/profile", "/change-password"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
    }
  });
});

test.describe("admin two-factor login", () => {
  test.describe.configure({ mode: "serial" });
  let secret = "";
  let recovery: string[] = [];
  const code = (offsetMs = 0) => new TOTP({ algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + offsetMs });

  test("admin enables 2FA and gets 10 recovery codes once; the banner goes away", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, ADMIN_2FA);
    await page.goto("/admin");
    await expect(page.getByTestId("twofa-banner")).toBeVisible();
    await page.goto("/admin/security");
    await page.getByRole("button", { name: "شروع فعال‌سازی" }).click();
    secret = (await page.getByTestId("totp-secret").textContent())!.trim();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    await expect(page.getByRole("img", { name: /کد QR/ })).toBeVisible();
    const form = page.getByTestId("twofa-confirm-form");
    await form.getByLabel("کد ۶ رقمی").fill("000000");
    await form.getByRole("button", { name: "تأیید و فعال‌سازی" }).click();
    await expect(form.getByText("کد وارد‌شده درست نیست", { exact: false })).toBeVisible();
    await form.getByLabel("کد ۶ رقمی").fill(code());
    await form.getByRole("button", { name: "تأیید و فعال‌سازی" }).click();
    const codes = page.getByTestId("recovery-codes").getByTestId("secret-value");
    await expect(codes).toHaveCount(10);
    recovery = (await codes.allTextContents()).map((c) => c.trim());
    await page.getByRole("link", { name: "ذخیره کردم، ادامه" }).click();
    await expect(page.getByTestId("twofa-status")).toBeVisible();
    await expect(page.getByTestId("twofa-banner")).toHaveCount(0);
    await logout(page);
    await context.close();
  });

  test("login needs the code: wrong code rejected, the next TOTP code works", async ({ page }) => {
    await login(page, ADMIN_2FA.phone, ADMIN_2FA.password);
    await expect(page).toHaveURL(/\/login\/2fa$/);
    // Still no session at this point.
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
    await page.goto("/login/2fa");
    await page.getByLabel("کد تأیید").fill("000000");
    await page.getByRole("button", { name: "تأیید" }).click();
    await expect(page.getByText("کد درست نیست.")).toBeVisible();
    // The enrollment code's time step was used; the next step's code (within the ±30 s window) is fresh.
    await page.getByLabel("کد تأیید").fill(code(30000));
    await page.getByRole("button", { name: "تأیید" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await logout(page);
  });

  test("a recovery code works exactly once", async ({ page }) => {
    await login(page, ADMIN_2FA.phone, ADMIN_2FA.password);
    await page.getByLabel("کد تأیید").fill(recovery[0]);
    await page.getByRole("button", { name: "تأیید" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await logout(page);

    await login(page, ADMIN_2FA.phone, ADMIN_2FA.password);
    await page.getByLabel("کد تأیید").fill(recovery[0]);
    await page.getByRole("button", { name: "تأیید" }).click();
    await expect(page.getByText("کد درست نیست.")).toBeVisible();
    await page.getByLabel("کد تأیید").fill(recovery[1]);
    await page.getByRole("button", { name: "تأیید" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/security");
    await expect(page.getByTestId("twofa-status")).toContainText("۸");
  });

  test("the main admin still logs in with password only", async ({ page }) => {
    await login(page, ADMIN.phone, ADMIN.password);
    await expect(page).toHaveURL(/\/admin$/);
  });
});

test("customer edits own profile; phone cannot be changed there", async ({ browser }) => {
  const { context, page } = await loggedInPage(browser, CUSTOMER);
  await page.goto("/account/profile");
  await expect(page.getByTestId("profile-phone")).toContainText("۰۹۱۲۹۹۹۰۰۰۲");
  await expect(page.getByTestId("profile-form").locator('input[name="phone"]')).toHaveCount(0);
  await page.getByLabel("نام و نام خانوادگی").fill("مشتری ویرایش‌شده");
  await page.getByLabel("ایمیل (اختیاری)").fill("customer@example.test");
  await page.getByRole("button", { name: "ذخیره پروفایل" }).click();
  await expect(page.getByText("پروفایل ذخیره شد.")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("user-name")).toHaveText("مشتری ویرایش‌شده");
  await context.close();
});
