import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { hash } from "@node-rs/argon2";
import { ADMIN, CUSTOMER, STYLIST2 } from "./global-setup";
import { clearRateLimits, loggedInPage, testDb } from "./helpers";

// Stylist "unavailable times": weekly block hides slots from customers, one-off full day, conflict
// warning with explicit confirmation + admin notification, and another stylist cannot touch the blocks.

const SLUG = "e2e-unavail";
const STYLIST_U = { phone: "09129990200", password: "unavail-stylist-password" };
const DAY = 86_400_000;
const WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
const tehranDay = (offset: number) => new Date(Date.now() + 210 * 60_000 + offset * DAY).toISOString().slice(0, 10);
const at = (date: string, min: number) => new Date(Date.parse(`${date}T00:00:00Z`) + (min - 210) * 60_000).toISOString();
const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 1) % 7;
const D = tehranDay(3);

let stylistId = "";

async function openDay(page: Page, date: string) {
  await page.goto(`/book?service=${SLUG}`);
  await page.getByTestId("stylist-list").getByRole("link").first().click();
  await page.locator(`[data-date="${date}"]`).click();
}
const slot = (page: Page, iso: string) => page.locator(`input[name="startsAt"][value="${iso}"]`);

test.describe("stylist unavailable times", () => {
  test.describe.configure({ mode: "serial" });
  let stylist: { context: BrowserContext; page: Page };
  let customer: { context: BrowserContext; page: Page };

  test.beforeAll(async ({ browser }) => {
    await clearRateLimits();
    const db = testDb();
    const s = await db.user.create({ data: { name: "آرایشگر عدم حضور", phone: STYLIST_U.phone, role: "STYLIST", passwordHash: await hash(STYLIST_U.password, { memoryCost: 19456, timeCost: 2, parallelism: 1 }) } });
    stylistId = s.id;
    const service = await db.service.create({ data: { name: "خدمت عدم حضور", slug: SLUG, priceRials: 1000000n, durationMin: 60 } });
    await db.stylistService.create({ data: { stylistId: s.id, serviceId: service.id } });
    await db.stylistWorkingHours.createMany({ data: Array.from({ length: 7 }, (_, weekday) => ({ stylistId: s.id, weekday, startMin: 9 * 60, endMin: 21 * 60 })) });
    await db.$disconnect();
    stylist = await loggedInPage(browser, STYLIST_U);
    customer = await loggedInPage(browser, CUSTOMER);
    stylist.page.on("dialog", (d) => d.accept());
  });
  test.afterAll(async () => {
    await stylist.context.close();
    await customer.context.close();
  });

  test("weekly block: the stylist adds it and the customer's slots disappear (this week and next)", async () => {
    const c = customer.page;
    await openDay(c, D);
    await expect(slot(c, at(D, 600))).toHaveCount(1);

    const s = stylist.page;
    await s.goto("/stylist/schedule");
    const f = s.getByTestId("recurring-form");
    await f.getByLabel("هر هفته", { exact: true }).check();
    await f.getByTestId("weekday-picker").getByLabel(WEEKDAYS[weekdayOf(D)], { exact: true }).check();
    await f.getByLabel("از ساعت", { exact: true }).fill("10:00");
    await f.getByLabel("تا ساعت", { exact: true }).fill("12:00");
    await f.getByLabel(/^یادداشت/).fill("کلاس آموزشی");
    await f.getByRole("button", { name: "ثبت زمان تکراری" }).click();
    await expect(f.getByText("زمان تکراری عدم حضور ثبت شد.")).toBeVisible();
    await expect(s.getByTestId("recurring-row")).toContainText(`هر هفته ${WEEKDAYS[weekdayOf(D)]}، ۱۰:۰۰ تا ۱۲:۰۰`);
    await expect(s.getByTestId("recurring-row")).toContainText("کلاس آموزشی");

    await openDay(c, D);
    await expect(slot(c, at(D, 540))).toHaveCount(1); // 09:00–10:00 only touches the block
    await expect(slot(c, at(D, 600))).toHaveCount(0);
    await expect(slot(c, at(D, 660))).toHaveCount(0);
    await expect(slot(c, at(D, 720))).toHaveCount(1);
    expect(await c.content()).not.toContain("کلاس آموزشی"); // the note is private
    const next = tehranDay(10);
    await openDay(c, next);
    await expect(slot(c, at(next, 600))).toHaveCount(0);
  });

  test("one-off full day: no slots that day; Jalali date shown while picking", async () => {
    const s = stylist.page;
    const d1 = tehranDay(4);
    const f = s.getByTestId("timeoff-form");
    await f.getByLabel("از تاریخ").fill(d1);
    await expect(f.getByTestId("to-fromDate-jalali")).toContainText("۱۴۰۵");
    await f.getByLabel("تا تاریخ").fill(d1);
    await f.getByRole("button", { name: "ثبت زمان یک‌باره" }).click();
    await expect(f.getByText("زمان عدم حضور ثبت شد.")).toBeVisible();
    await expect(s.getByTestId("timeoff-row")).toHaveCount(1);
    await openDay(customer.page, d1);
    await expect(customer.page.locator('input[name="startsAt"]')).toHaveCount(0);
  });

  test("overlap with an active booking: warning with the booking, explicit confirmation, booking kept, admin notified", async ({ browser }) => {
    const d2 = tehranDay(5);
    const db = testDb();
    const cust = await db.user.findUniqueOrThrow({ where: { phone: CUSTOMER.phone } });
    const b = await db.booking.create({ data: { customerId: cust.id, stylistId, itemName: "خدمت عدم حضور", startsAt: new Date(at(d2, 840)), endsAt: new Date(at(d2, 900)), durationMin: 60, priceRials: 1000000n, status: "AWAITING_APPOINTMENT" } });

    const s = stylist.page;
    await s.goto("/stylist/schedule");
    const f = s.getByTestId("timeoff-form");
    await f.getByLabel("از تاریخ").fill(d2);
    await f.getByLabel("از ساعت (خالی = اول روز)").fill("13:00");
    await f.getByLabel("تا تاریخ").fill(d2);
    await f.getByLabel("تا ساعت (خالی = آخر روز)").fill("16:00");
    await f.getByRole("button", { name: "ثبت زمان یک‌باره" }).click();
    await expect(f.getByTestId("conflict-list")).toContainText("خدمت عدم حضور");
    expect(await db.stylistTimeOff.count({ where: { stylistId, startsAt: new Date(at(d2, 780)) } })).toBe(0);

    await f.getByTestId("confirm-conflicts").check();
    await f.getByRole("button", { name: "ثبت زمان یک‌باره" }).click();
    await expect(f.getByText("زمان عدم حضور ثبت شد.")).toBeVisible();
    expect(await db.stylistTimeOff.count({ where: { stylistId, startsAt: new Date(at(d2, 780)) } })).toBe(1);
    expect((await db.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe("AWAITING_APPOINTMENT");
    await db.$disconnect();

    const a = await loggedInPage(browser, ADMIN);
    await a.page.goto("/notifications");
    const row = a.page.getByTestId("notification-row").filter({ hasText: "تداخل" }).first();
    await expect(row).toContainText("آرایشگر عدم حضور");
    await a.page.goto(`/admin/schedules?stylist=${stylistId}`);
    await expect(a.page.getByTestId("recurring-row")).toHaveCount(1); // admin sees and manages the same blocks
    await a.context.close();
  });

  test("another stylist cannot add to or delete these blocks, even with forged form values", async ({ browser }) => {
    const db = testDb();
    const blockId = (await db.stylistRecurringBlock.findFirstOrThrow({ where: { stylistId } })).id;
    const o = await loggedInPage(browser, STYLIST2);
    o.page.on("dialog", (d) => d.accept());
    await o.page.goto("/stylist/schedule");
    await expect(o.page.getByTestId("recurring-row")).toHaveCount(0); // sees only their own

    // Forged stylistId on the add form: the server uses the signed-in stylist instead.
    const f = o.page.getByTestId("recurring-form");
    await f.locator('input[name="stylistId"]').evaluate((el, id) => ((el as HTMLInputElement).value = id), stylistId);
    await f.getByLabel("هر روز", { exact: true }).check();
    await f.getByLabel("تمام روز").check();
    await f.getByRole("button", { name: "ثبت زمان تکراری" }).click();
    await expect(f.getByText("زمان تکراری عدم حضور ثبت شد.")).toBeVisible();
    expect(await db.stylistRecurringBlock.count({ where: { stylistId } })).toBe(1); // unchanged
    const own = await db.stylistRecurringBlock.findFirstOrThrow({ where: { stylist: { phone: STYLIST2.phone } } });

    // Forged id on the delete form: refused, the block stays.
    const del = o.page.getByTestId("recurring-row").first();
    await del.locator('input[name="id"]').evaluate((el, id) => ((el as HTMLInputElement).value = id), blockId);
    await del.getByRole("button").click();
    await o.page.waitForLoadState("networkidle");
    expect(await db.stylistRecurringBlock.count({ where: { id: blockId } })).toBe(1);
    expect(await db.stylistRecurringBlock.count({ where: { id: own.id } })).toBe(1);
    await db.$disconnect();
    await o.context.close();
  });
});
