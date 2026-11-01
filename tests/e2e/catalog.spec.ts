import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN, CUSTOMER, STYLIST } from "./global-setup";
import { clearRateLimits, loggedInPage } from "./helpers";

const ADMIN_CATALOG_PAGES = ["/admin/catalog/categories", "/admin/catalog/services", "/admin/catalog/packages", "/admin/shop/categories", "/admin/shop/products"];
const png = (color: string) => sharp({ create: { width: 400, height: 300, channels: 3, background: color } }).png().toBuffer();

test.beforeAll(async () => {
  await clearRateLimits();
});

test.describe("admin catalog management", () => {
  test.describe.configure({ mode: "serial" });
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ({ context, page } = await loggedInPage(browser, ADMIN));
  });
  test.afterAll(async () => {
    await context.close();
  });

  test("empty public catalog shows clear empty states", async () => {
    for (const path of ["/services", "/packages", "/shop"]) {
      await page.goto(path);
      await expect(page.getByTestId("catalog-empty")).toBeVisible();
    }
  });

  test("admin creates a category with an icon and a service with price, duration, stylist and image", async () => {
    await page.goto("/admin/catalog/categories");
    await page.getByText("افزودن دسته").click();
    const cat = page.getByTestId("category-add-form");
    await cat.getByLabel("نام دسته").fill("خدمات مو");
    await cat.getByLabel("آیکون").selectOption("scissors");
    await cat.getByRole("button", { name: "افزودن" }).click();
    await expect(page.getByTestId("category-row")).toHaveCount(1);

    await page.goto("/admin/catalog/services");
    await page.getByText("خدمت جدید").click();
    const f = page.getByTestId("service-form");
    await f.getByLabel("نام خدمت").fill("کوتاهی مو آقایان");
    await f.getByLabel("نامک (آدرس: /services/…)").fill("men-haircut");
    await f.getByLabel("دسته").selectOption({ label: "خدمات مو" });
    await f.getByLabel(/^قیمت \(ریال/).fill("-5");
    await f.getByLabel(/^مدت \(دقیقه/).fill("700");
    await f.getByRole("button", { name: "ساخت خدمت" }).click();
    await expect(f.getByLabel(/^قیمت \(ریال/)).toHaveAttribute("aria-invalid", "true");
    await expect(f.getByLabel(/^مدت \(دقیقه/)).toHaveAttribute("aria-invalid", "true");
    await f.getByLabel(/^قیمت \(ریال/).fill("۱٬۵۰۰٬۰۰۰");
    await f.getByLabel(/^مدت \(دقیقه/).fill("45");
    await f.getByLabel("نمایش در صفحه اصلی").check();
    await f.getByRole("button", { name: "ساخت خدمت" }).click();
    await expect(page).toHaveURL(/\/admin\/catalog\/services\/[^/]+$/);

    const sty = page.getByTestId("stylists-form");
    await sty.getByLabel("آرایشگر تست").check();
    await sty.getByRole("button", { name: "ذخیره آرایشگرها" }).click();
    await expect(sty.getByText("آرایشگرهای این خدمت ذخیره شد.")).toBeVisible();

    const img = page.getByTestId("add-image-form");
    await img.getByLabel("تصویر جدید").setInputFiles({ name: "cut.png", mimeType: "image/png", buffer: await png("#8b5a2b") });
    await img.getByLabel("متن جایگزین تصویر (alt)").fill("نمونه کوتاهی مو");
    await img.getByRole("button", { name: "افزودن تصویر" }).click();
    await expect(page.getByTestId("catalog-images").getByRole("img", { name: "نمونه کوتاهی مو" })).toBeVisible();
  });

  test("the service is public with price, duration, icon and image; home shows it as featured", async () => {
    await page.goto("/services");
    const group = page.getByTestId("service-group");
    await expect(group.getByRole("heading", { name: "خدمات مو" })).toBeVisible();
    const card = group.getByTestId("catalog-card");
    await expect(card).toContainText("کوتاهی مو آقایان");
    await expect(card.getByTestId("price")).toHaveText("۱٬۵۰۰٬۰۰۰ ریال");
    await expect(card).toContainText("۴۵ دقیقه");
    await card.click();
    await expect(page).toHaveURL(/\/services\/men-haircut$/);
    await expect(page.getByTestId("page-title")).toHaveText("کوتاهی مو آقایان");
    await expect(page.getByTestId("gallery").getByRole("img", { name: "نمونه کوتاهی مو" })).toBeVisible();
    await expect(page.getByTestId("book-button")).toHaveAttribute("href", "/book?service=men-haircut");
    expect(await (await page.request.get("/sitemap.xml")).text()).toContain("/services/men-haircut");

    await page.goto("/");
    const home = page.getByTestId("home-section-SERVICES");
    await expect(home.getByRole("link", { name: /خدمات مو/ })).toBeVisible();
    await expect(home.getByTestId("catalog-card")).toContainText("کوتاهی مو آقایان");
  });

  test("admin creates a package and a product; deactivating hides them publicly", async () => {
    await page.goto("/admin/catalog/packages");
    await page.getByText("پکیج جدید").click();
    const pf = page.getByTestId("package-form");
    await pf.getByLabel("نام پکیج").fill("پکیج داماد");
    await pf.getByLabel("نامک (آدرس: /packages/…)").fill("groom");
    await pf.getByLabel("قیمت (ریال)").fill("5000000");
    await pf.getByRole("button", { name: "ساخت پکیج" }).click();
    await expect(pf.getByText("حداقل یک خدمت را انتخاب کنید.")).toBeVisible();
    await pf.getByLabel("کوتاهی مو آقایان").check();
    await pf.getByRole("button", { name: "ساخت پکیج" }).click();
    await expect(page).toHaveURL(/\/admin\/catalog\/packages\/[^/]+$/);
    await page.goto("/packages/groom");
    await expect(page.getByTestId("page-title")).toHaveText("پکیج داماد");
    await expect(page.getByText("۴۵ دقیقه")).toBeVisible(); // duration = sum of services

    await page.goto("/admin/shop/products");
    await page.getByText("محصول جدید").click();
    const prf = page.getByTestId("product-form");
    await prf.getByLabel("نام محصول").fill("شامپو تست");
    await prf.getByLabel("نامک (آدرس: /shop/…)").fill("test-shampoo");
    await prf.getByLabel("قیمت (ریال)").fill("850000");
    await prf.getByLabel("موجودی (خالی = نامحدود)").fill("3");
    await prf.getByRole("button", { name: "ساخت محصول" }).click();
    await expect(page).toHaveURL(/\/admin\/shop\/products\/[^/]+$/);
    await page.goto("/shop/test-shampoo");
    await expect(page.getByTestId("product-buy")).toContainText("موجودی: ۳");

    await page.goto("/admin/shop/products");
    await page.getByTestId("product-row").getByRole("link", { name: "شامپو تست" }).click();
    await page.getByTestId("product-form").getByLabel("فعال (نمایش در فروشگاه)").uncheck();
    await page.getByTestId("product-form").getByRole("button", { name: "ذخیره" }).click();
    await expect(page.getByText("محصول ذخیره شد.")).toBeVisible();
    expect((await page.request.get("/shop/test-shampoo")).status()).toBe(404);
    // Turn it back on for the shop tests.
    await page.getByTestId("product-form").getByLabel("فعال (نمایش در فروشگاه)").check();
    await page.getByTestId("product-form").getByRole("button", { name: "ذخیره" }).click();
    await expect(page.getByText("محصول ذخیره شد.")).toBeVisible();
  });
});

for (const [name, user] of [["customer", CUSTOMER], ["stylist", STYLIST]] as const) {
  test(`${name} gets "no access" on catalog admin pages`, async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, user);
    for (const path of ADMIN_CATALOG_PAGES) {
      await page.goto(path);
      await expect(page.getByTestId("forbidden")).toBeVisible();
    }
    await context.close();
  });
}

test("unknown catalog slugs are 404", async ({ request }) => {
  for (const p of ["/services/nope", "/packages/nope", "/shop/nope", "/services/..%2Fadmin"]) expect((await request.get(p)).status()).toBe(404);
});

test("service without price/duration: admin leaves them empty and picks an icon; public page shows «تعیین نشده», no booking", async ({ browser }) => {
  const { context, page } = await loggedInPage(browser, ADMIN);
  await page.goto("/admin/catalog/services");
  await page.getByText("خدمت جدید").click();
  const f = page.getByTestId("service-form");
  await f.getByLabel("نام خدمت").fill("بوتاکس مو");
  await f.getByLabel("نامک (آدرس: /services/…)").fill("hair-botox");
  await f.getByLabel("آیکون").selectOption("syringe");
  await f.getByRole("button", { name: "ساخت خدمت" }).click();
  await expect(page).toHaveURL(/\/admin\/catalog\/services\/[^/]+$/);
  await page.goto("/admin/catalog/services");
  await expect(page.getByText("قیمت تعیین نشده").first()).toBeVisible();
  await context.close();

  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto("/services");
  const card = g.getByTestId("catalog-card").filter({ hasText: "بوتاکس مو" });
  await expect(card.getByTestId("service-icon").first()).toHaveAttribute("data-icon", "syringe");
  await expect(card.getByTestId("price")).toHaveText("قیمت: تعیین نشده");
  await g.goto("/services/hair-botox");
  await expect(g.getByText("مدت: تعیین نشده")).toBeVisible();
  await expect(g.getByTestId("book-button")).toHaveCount(0);
  await guest.close();
});
