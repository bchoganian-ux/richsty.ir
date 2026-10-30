import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN, CUSTOMER, STYLIST } from "./global-setup";
import { loggedInPage } from "./helpers";

const ADMIN_PAGES = ["/admin/settings", "/admin/menus"];

test.describe("admin CMS (super admin)", () => {
  test.describe.configure({ mode: "serial" });
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ({ context, page } = await loggedInPage(browser, ADMIN));
  });
  test.afterAll(async () => {
    await context.close();
  });

  test("edited business name and phone appear in the public footer", async () => {
    await page.goto("/admin/settings");
    await page.getByLabel("نام مجموعه").fill("سالن آزمایشی");
    await page.getByLabel("تلفن تماس").fill("۰۲۱۱۲۳۴۵۶۷۸");
    await page.getByRole("button", { name: "ذخیره تنظیمات" }).click();
    await expect(page.getByText("تنظیمات ذخیره شد.")).toBeVisible();

    await page.goto("/");
    await expect(page.getByTestId("footer-business-name")).toHaveText("سالن آزمایشی");
    const phone = page.getByTestId("footer-phone");
    await expect(phone).toHaveText("۰۲۱۱۲۳۴۵۶۷۸");
    await expect(phone).toHaveAttribute("href", "tel:02112345678");
  });

  test("invalid phone is rejected and not saved", async () => {
    await page.goto("/admin/settings");
    await page.getByLabel("تلفن تماس").fill("12345");
    await page.getByRole("button", { name: "ذخیره تنظیمات" }).click();
    await expect(page.getByLabel("تلفن تماس")).toHaveAttribute("aria-invalid", "true");
    await page.goto("/");
    await expect(page.getByTestId("footer-phone")).toHaveAttribute("href", "tel:02112345678");
  });

  test("added header menu item appears in the public header", async () => {
    await page.goto("/admin/menus");
    const section = page.getByTestId("menu-section-HEADER");
    await section.getByText("افزودن لینک به").click();
    const form = page.getByTestId("menu-add-form-HEADER");
    await form.getByLabel("عنوان").fill("درباره ما");
    await form.getByLabel("آدرس لینک").fill("/about");
    await form.getByRole("button", { name: "افزودن" }).click();
    await expect(section.getByTestId("menu-item-row")).toHaveCount(2);

    await page.goto("/");
    await expect(page.getByTestId("header-nav").getByRole("link", { name: "درباره ما" })).toHaveAttribute("href", "/about");
  });

  test("unsafe menu link is rejected", async () => {
    await page.goto("/admin/menus");
    const section = page.getByTestId("menu-section-HEADER");
    await section.getByText("افزودن لینک به").click();
    const form = page.getByTestId("menu-add-form-HEADER");
    await form.getByLabel("عنوان").fill("بد");
    await form.getByLabel("آدرس لینک").fill("javascript:alert(1)");
    await form.getByRole("button", { name: "افزودن" }).click();
    await expect(form.getByLabel("آدرس لینک")).toHaveAttribute("aria-invalid", "true");
    await page.reload();
    await expect(section.getByTestId("menu-item-row")).toHaveCount(2);
  });
});

for (const [name, user] of [["customer", CUSTOMER], ["stylist", STYLIST]] as const) {
  test(`${name} gets "no access" on admin CMS pages`, async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, user);
    for (const path of ADMIN_PAGES) {
      await page.goto(path);
      await expect(page.getByTestId("forbidden")).toBeVisible();
      await expect(page.getByTestId("settings-form")).toHaveCount(0);
      await expect(page.getByTestId("menu-section-HEADER")).toHaveCount(0);
    }
    await context.close();
  });
}

for (const path of ADMIN_PAGES) {
  test(`guest is redirected to login from ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
  });
}
