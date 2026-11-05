import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN, SENIOR, STYLIST } from "./global-setup";
import { clearRateLimits, login, loggedInPage, testDb } from "./helpers";

// «همکاری با ما»: public form → admin/senior stylist review → approval creates the STYLIST account.
// Named flows-* so it runs after catalog.spec (which expects an empty catalog first).

const png = () => sharp({ create: { width: 300, height: 300, channels: 3, background: "#7a5230" } }).png().toBuffer();
const APPLICANT = { name: "متقاضی همکاری تست", phone: "09129990300" };
let photoUrl = "";

async function submit(page: Page, name: string, phone: string, withPhoto: boolean) {
  await page.goto("/careers");
  const f = page.getByTestId("application-form");
  await f.getByLabel("نام و نام خانوادگی").fill(name);
  await f.getByLabel("شماره موبایل").fill(phone);
  await f.getByLabel("سال‌های سابقه کار").fill("۷");
  await f.getByTestId("application-services").locator('input[type="checkbox"]').first().check();
  await f.getByLabel("درباره مدارک و سوابق شما").fill("هفت سال سابقه کوتاهی و رنگ مو در سالن‌های معتبر، دارای مدرک فنی و حرفه‌ای.");
  if (withPhoto) await f.getByLabel(/عکس نمونه‌کار/).setInputFiles({ name: "work.png", mimeType: "image/png", buffer: await png() });
  await f.getByRole("button", { name: "ارسال درخواست همکاری" }).click();
  await expect(f.getByText("درخواست شما ثبت شد.")).toBeVisible();
}

test.describe("cooperation requests", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    await clearRateLimits();
    const db = testDb();
    await db.service.upsert({ where: { slug: "e2e-apply" }, update: {}, create: { name: "خدمت همکاری تست", slug: "e2e-apply", priceRials: 1n, durationMin: 30 } });
    await db.$disconnect();
  });

  test("guest finds the form in the footer and sends a request with a photo; validation shows field errors", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("footer-careers").click();
    await expect(page).toHaveURL(/\/careers$/);
    await page.getByRole("button", { name: "ارسال درخواست همکاری" }).click();
    await expect(page.getByLabel("شماره موبایل")).toHaveAttribute("aria-invalid", "true");
    await submit(page, APPLICANT.name, APPLICANT.phone, true);
  });

  test("senior stylist is notified, sees the private photo, approves → STYLIST account + one-time password; publishes the profile", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, SENIOR);
    page.on("dialog", (d) => d.accept());
    await page.goto("/notifications");
    await page.getByTestId("notification-row").filter({ hasText: "درخواست همکاری جدید" }).first().getByRole("button", { name: "مشاهده" }).click();
    await expect(page).toHaveURL(/\/stylist\/senior\/applications\/[a-z0-9]+$/);
    const detail = page.getByTestId("application-detail");
    await expect(detail).toContainText(APPLICANT.name);
    photoUrl = (await detail.getByTestId("application-photo").getAttribute("src"))!;
    expect((await page.request.get(photoUrl)).status()).toBe(200);

    await page.getByTestId("application-approve").getByLabel(/یادداشت داخلی/).fill("مصاحبه حضوری انجام شد");
    await page.getByTestId("application-approve").getByRole("button", { name: "تأیید و ساخت حساب آرایشگر" }).click();
    const secret = page.getByTestId("temp-password");
    await expect(secret).toBeVisible();
    const temp = (await secret.getByTestId("secret-value").textContent())?.trim() ?? "";
    expect(temp.length).toBeGreaterThanOrEqual(12);

    const db = testDb();
    const u = await db.user.findUniqueOrThrow({ where: { phone: APPLICANT.phone }, include: { stylistServices: true, teamMember: true } });
    expect(u).toMatchObject({ role: "STYLIST", mustChangePassword: true });
    expect(u.stylistServices.length).toBe(1);
    expect(u.teamMember?.isPublished).toBe(false);
    expect(await db.auditLog.count({ where: { action: "application.approved" } })).toBe(1);

    await page.reload();
    await expect(page.getByTestId("application-status").first()).toHaveText("تأییدشده");
    await page.getByTestId("application-publish").getByRole("button").click();
    await expect(page.getByTestId("application-account")).toContainText("پروفایل در صفحه تیم منتشر شده است.");
    expect((await db.teamMember.findUniqueOrThrow({ where: { userId: u.id } })).isPublished).toBe(true);
    await db.$disconnect();
    await context.close();

    // The new stylist signs in with the temporary password and must change it first.
    const fresh = await browser.newContext();
    const p = await fresh.newPage();
    await login(p, APPLICANT.phone, temp);
    await expect(p).toHaveURL(/\/change-password/);
    await fresh.close();
  });

  test("normal stylists and guests cannot see requests or photos; admin rejects another request with a note", async ({ browser }) => {
    const st = await loggedInPage(browser, STYLIST);
    for (const p of ["/stylist/senior/applications", "/admin/applications"]) expect((await st.page.goto(p))?.status(), p).toBe(403);
    expect((await st.page.request.get(photoUrl)).status()).toBe(404);
    await st.context.close();
    const guest = await browser.newContext();
    expect((await guest.request.get(photoUrl)).status()).toBe(404);
    const g = await guest.newPage();
    await submit(g, "متقاضی دوم", "09129990301", false);
    await guest.close();

    const { context, page } = await loggedInPage(browser, ADMIN);
    await page.goto("/admin/applications?status=NEW");
    await page.getByTestId("application-row").filter({ hasText: "متقاضی دوم" }).click();
    const rej = page.getByTestId("application-rejected");
    await rej.getByLabel(/یادداشت داخلی/).fill("فعلاً نیرو نمی‌خواهیم");
    await rej.getByRole("button", { name: "رد درخواست" }).click();
    await expect(page.getByTestId("application-detail").getByTestId("application-status")).toHaveText("ردشده");
    await expect(page.getByTestId("application-note")).toHaveText("فعلاً نیرو نمی‌خواهیم");
    await page.goto("/admin/applications?status=APPROVED");
    await expect(page.getByTestId("application-row").filter({ hasText: APPLICANT.name })).toHaveCount(1);
    await context.close();
  });
});
