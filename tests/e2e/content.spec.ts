import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN, CUSTOMER, STYLIST } from "./global-setup";
import { loggedInPage } from "./helpers";

const NEW_ADMIN_PAGES = ["/admin/pages", "/admin/home", "/admin/team", "/admin/badges", "/admin/messages"];
const png = (color: string) => sharp({ create: { width: 300, height: 300, channels: 3, background: color } }).png().toBuffer();

test.describe("admin content management", () => {
  test.describe.configure({ mode: "serial" });
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    ({ context, page } = await loggedInPage(browser, ADMIN));
  });
  test.afterAll(async () => {
    await context.close();
  });

  test("admin edits the about page and the change is public", async () => {
    await page.goto("/admin/pages");
    await page.getByTestId("admin-page-list").getByRole("link", { name: "درباره ما" }).click();
    await expect(page).toHaveURL(/\/admin\/pages\/[^/]+$/);
    await page.getByLabel("متن صفحه").fill("## داستان ما\nمتن تازه درباره سالن\n\n<script>window.__x=1</script>");
    await page.getByRole("button", { name: "ذخیره صفحه" }).click();
    await expect(page.getByText("صفحه ذخیره شد.")).toBeVisible();

    await page.goto("/about");
    await expect(page.getByTestId("page-title")).toHaveText("درباره ما");
    await expect(page.getByRole("heading", { level: 2, name: "داستان ما" })).toBeVisible();
    await expect(page.getByText("متن تازه درباره سالن")).toBeVisible();
    await expect(page.getByText("<script>window.__x=1</script>")).toBeVisible(); // shown as text, not run
    expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x)).toBeUndefined();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/about$/);
  });

  test("unpublished page is 404 until published; sitemap follows", async ({ request }) => {
    await page.goto("/admin/pages");
    await page.getByText("صفحه جدید").click();
    const form = page.getByTestId("new-page-form");
    await form.getByLabel("عنوان").fill("صفحه آزمایشی");
    await form.getByLabel("نامک (آدرس)").fill("e2e-page");
    await form.getByRole("button", { name: "ساخت صفحه" }).click();
    await expect(page).toHaveURL(/\/admin\/pages\/[^/]+$/);

    expect((await request.get("/p/e2e-page")).status()).toBe(404);
    expect((await request.get("/p/terms")).status()).toBe(404); // seeded draft
    expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/p/e2e-page");

    await page.getByLabel("متن صفحه").fill("متن صفحه آزمایشی");
    await page.getByLabel("منتشر شود").check();
    await page.getByRole("button", { name: "ذخیره صفحه" }).click();
    await expect(page.getByText("صفحه ذخیره شد.")).toBeVisible();

    const res = await page.goto("/p/e2e-page");
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId("page-title")).toHaveText("صفحه آزمایشی");
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/p/e2e-page");
    expect(sitemap).not.toContain("/p/terms");
  });

  test("admin adds a home section and it appears on the home page", async () => {
    await page.goto("/admin/home");
    await page.getByText("افزودن بخش").click();
    const form = page.getByTestId("home-section-add-form");
    await form.getByLabel("نوع بخش").selectOption("INTRO");
    await form.getByLabel("عنوان", { exact: true }).fill("بخش آزمایشی");
    await form.getByLabel("متن (اختیاری)").fill("متن بخش آزمایشی");
    await form.getByRole("button", { name: "افزودن" }).click();
    await expect(page.getByTestId("home-section-row")).toHaveCount(7); // 6 seeded (incl. PORTFOLIO, LATEST_POSTS) + the new one
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 2, name: "بخش آزمایشی" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  });

  test("admin adds a team member with photo; /team shows public fields only", async () => {
    await page.goto("/admin/team");
    await page.getByText("افزودن عضو تیم").click();
    const form = page.getByTestId("team-member-add-form");
    await form.getByLabel("نام نمایشی").fill("مریم تست");
    await form.getByLabel("سمت (اختیاری)").fill("آرایشگر ارشد");
    await form.getByLabel("تخصص‌ها (با ، جدا کنید)").fill("رنگ مو، کوتاهی");
    await form.getByLabel(/حساب آرایشگر/).selectOption({ label: "آرایشگر تست" });
    await form.getByLabel("عکس (اختیاری)").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: await png("#a0522d") });
    await form.getByLabel("متن جایگزین تصویر (alt)").fill("عکس مریم");
    await form.getByLabel("منتشر شود").check();
    await form.getByRole("button", { name: "افزودن" }).click();
    await expect(page.getByTestId("team-member-row")).toHaveCount(1);

    await page.goto("/team");
    const card = page.getByTestId("team-card");
    await expect(card).toHaveCount(1);
    await expect(card.getByRole("heading", { name: "مریم تست" })).toBeVisible();
    await expect(card.getByText("رنگ مو")).toBeVisible();
    const img = card.getByRole("img", { name: "عکس مریم" });
    await expect(img).toBeVisible();
    const src = await img.getAttribute("src");
    expect(src).toMatch(/^\/media\/[a-f0-9]{32}\.webp$/);
    const media = await page.request.get(src!);
    expect(media.headers()["content-type"]).toBe("image/webp");
    expect(media.headers()["x-content-type-options"]).toBe("nosniff");
    const html = await page.content();
    expect(html).not.toContain(STYLIST.phone);
  });

  test("an invalid upload (SVG renamed to .png) is rejected", async () => {
    await page.goto("/admin/team");
    await page.getByText("افزودن عضو تیم").click();
    const form = page.getByTestId("team-member-add-form");
    await form.getByLabel("نام نمایشی").fill("بد");
    await form.getByLabel("عکس (اختیاری)").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
    await form.getByLabel("متن جایگزین تصویر (alt)").fill("تصویر بد");
    await form.getByRole("button", { name: "افزودن" }).click();
    await expect(form.getByText("فقط تصویر JPG، PNG یا WebP مجاز است.")).toBeVisible();
    await expect(page.getByTestId("team-member-row")).toHaveCount(1);
  });

  test("trust badge appears in the footer only when published", async () => {
    await page.goto("/admin/badges");
    await page.getByText("افزودن نماد").click();
    const form = page.getByTestId("badge-add-form");
    await form.getByLabel("عنوان نماد").fill("نماد آزمایشی");
    await form.getByLabel("لینک تأیید (https، اختیاری)").fill("https://example.com/verify");
    await form.getByLabel("تصویر نماد").setInputFiles({ name: "badge.png", mimeType: "image/png", buffer: await png("#1e90ff") });
    await form.getByLabel("متن جایگزین تصویر (alt)").fill("نماد آزمایشی");
    await form.getByRole("button", { name: "افزودن" }).click();
    await expect(page.getByTestId("badge-row")).toHaveCount(1);

    await page.goto("/");
    await expect(page.getByTestId("footer-badges")).toHaveCount(0);

    await page.goto("/admin/badges");
    const edit = page.getByTestId("badge-form");
    await edit.getByLabel("منتشر شود").check();
    await edit.getByRole("button", { name: "ذخیره" }).click();
    await expect(edit.getByText("ذخیره شد.")).toBeVisible();

    await page.goto("/");
    const badge = page.getByTestId("footer-badges").getByRole("img", { name: "نماد آزمایشی" });
    await expect(badge).toBeVisible();
    await expect(page.getByTestId("footer-badges").getByRole("link")).toHaveAttribute("href", "https://example.com/verify");
  });

  test("contact form validates, stores the message and the admin sees it", async ({ browser }) => {
    const guest = await browser.newContext();
    const g = await guest.newPage();
    await g.goto("/contact");
    await g.getByRole("button", { name: "ارسال پیام" }).click();
    await expect(g.getByLabel("نام", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expect(g.getByLabel("شماره موبایل")).toHaveAttribute("aria-invalid", "true");
    await g.getByLabel("نام", { exact: true }).fill("مهمان تست");
    await g.getByLabel("شماره موبایل").fill("۰۹۱۲۷۷۷۶۶۵۵");
    await g.getByLabel("پیام").fill("سلام، برای پنجشنبه عصر وقت خالی دارید؟");
    await g.getByRole("button", { name: "ارسال پیام" }).click();
    await expect(g.getByText("پیام شما ثبت شد.", { exact: false })).toBeVisible();
    await guest.close();

    await page.goto("/admin/messages");
    const row = page.getByTestId("message-row").filter({ hasText: "مهمان تست" });
    await expect(row).toBeVisible();
    await expect(row.getByText("برای پنجشنبه عصر")).toBeVisible();
    await row.getByRole("button", { name: "علامت به‌عنوان بررسی‌شده" }).click();
    await expect(row.getByText("بررسی شد")).toBeVisible();
  });
});

for (const [name, user] of [["customer", CUSTOMER], ["stylist", STYLIST]] as const) {
  test(`${name} gets "no access" on every new admin page`, async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, user);
    for (const path of NEW_ADMIN_PAGES) {
      await page.goto(path);
      await expect(page.getByTestId("forbidden")).toBeVisible();
      await expect(page.getByTestId("admin-nav")).toHaveCount(0);
    }
    await context.close();
  });
}

test("guest is redirected to login from every new admin page", async ({ page }) => {
  for (const path of NEW_ADMIN_PAGES) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
  }
});

test("robots.txt disallows private areas and points to the sitemap", async ({ request }) => {
  const txt = await (await request.get("/robots.txt")).text();
  for (const p of ["/admin", "/account", "/stylist", "/login", "/register"]) expect(txt).toContain(`Disallow: ${p}`);
  expect(txt).toMatch(/Sitemap: .*\/sitemap\.xml/);
});

test("unknown media files and traversal attempts are 404", async ({ request }) => {
  for (const p of ["/media/0123456789abcdef0123456789abcdef.webp", "/media/..%2F..%2F.env", "/media/x.svg"]) expect((await request.get(p)).status()).toBe(404);
});
