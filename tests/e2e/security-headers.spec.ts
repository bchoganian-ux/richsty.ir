import { expect, test, type Page } from "@playwright/test";
import { ADMIN, CUSTOMER, STYLIST } from "./global-setup";
import { clearRateLimits, loggedInPage } from "./helpers";

test.beforeAll(async () => {
  await clearRateLimits();
});

function collectCspViolations(page: Page) {
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to (execute|load|apply)/i.test(m.text())) violations.push(m.text());
  });
  page.on("pageerror", (e) => violations.push(`pageerror: ${e.message}`));
  return violations;
}

test.describe("CSP with per-request nonce", () => {
  test("script-src has a fresh nonce and no 'unsafe-inline'; other security headers present", async ({ request }) => {
    const a = await request.get("/");
    const b = await request.get("/");
    const csp = a.headers()["content-security-policy"];
    const script = csp.split(";").find((d) => d.trim().startsWith("script-src"))!;
    expect(script).toMatch(/'nonce-[A-Za-z0-9+/=]{16,}'/);
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'"); // production build
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    const nonceOf = (h: string) => /'nonce-([^']+)'/.exec(h)![1];
    expect(nonceOf(csp)).not.toBe(nonceOf(b.headers()["content-security-policy"]));
    // The inline theme script carries this request's nonce.
    const html = await a.text();
    expect(html).toContain(`nonce="${nonceOf(csp)}"`);
    const h = a.headers();
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("main public pages run with no CSP violations (theme script and client components work)", async ({ page }) => {
    const violations = collectCspViolations(page);
    for (const path of ["/", "/services", "/shop", "/portfolio", "/blog", "/team", "/contact", "/login", "/register"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", /light|dark/); // inline theme script ran
      await page.waitForLoadState("networkidle");
    }
    // A client-side interaction still works (theme toggle is a client component).
    await page.goto("/");
    await page.getByRole("button", { name: /کلیک برای تغییر/ }).first().click();
    expect(violations).toEqual([]);
  });

  test("signed-in dashboards run with no CSP violations", async ({ browser }) => {
    for (const [user, paths] of [
      [ADMIN, ["/admin", "/admin/reports", "/admin/system", "/admin/bookings", "/admin/blog"]],
      [CUSTOMER, ["/account", "/account/bookings", "/notifications"]],
      [STYLIST, ["/stylist", "/stylist/bookings"]],
    ] as const) {
      const { context, page } = await loggedInPage(browser, user);
      const violations = collectCspViolations(page);
      for (const p of paths) {
        await page.goto(p);
        await page.waitForLoadState("networkidle");
      }
      expect(violations, user.phone).toEqual([]);
      await context.close();
    }
  });
});

test.describe("403 for the wrong role", () => {
  test("pages answer HTTP 403 with the no-access page; guests are sent to login", async ({ browser }) => {
    const { context, page } = await loggedInPage(browser, CUSTOMER);
    for (const p of ["/admin", "/admin/reports", "/stylist/bookings"]) {
      const res = await page.goto(p);
      expect(res!.status(), p).toBe(403);
      await expect(page.getByTestId("forbidden")).toBeVisible();
      await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
    }
    await context.close();
    const anon = await browser.newContext();
    const g = await anon.newPage();
    await g.goto("/admin/reports");
    await expect(g).toHaveURL(/\/login\?next=%2Fadmin%2Freports/);
    await anon.close();
  });
});
