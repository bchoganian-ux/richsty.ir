import { describe, expect, it } from "vitest";
import { loginSchema, normalizeIranMobile, registerSchema, safeRedirectPath } from "@/lib/validation";

describe("normalizeIranMobile", () => {
  it.each([
    ["09121234567", "09121234567"],
    ["۰۹۱۲۱۲۳۴۵۶۷", "09121234567"],
    ["+989121234567", "09121234567"],
    ["00989121234567", "09121234567"],
    ["9121234567", "09121234567"],
    ["0912 123 4567", "09121234567"],
  ])("%s -> %s", (input, out) => expect(normalizeIranMobile(input)).toBe(out));
  it.each(["", "0912123456", "08121234567", "abc", "091212345678"])("rejects %s", (input) => expect(normalizeIranMobile(input)).toBeNull());
});

describe("schemas", () => {
  it("register ignores extra fields such as role (no mass assignment)", () => {
    const r = registerSchema.parse({ name: "علی", phone: "09121234567", password: "a-long-password", role: "SUPER_ADMIN" });
    expect(r).toEqual({ name: "علی", phone: "09121234567", password: "a-long-password" });
  });
  it("register rejects short passwords", () => {
    expect(registerSchema.safeParse({ name: "علی", phone: "09121234567", password: "short" }).success).toBe(false);
  });
  it("login rejects invalid phone", () => {
    expect(loginSchema.safeParse({ phone: "123", password: "x" }).success).toBe(false);
  });
});

describe("safeRedirectPath (open redirect protection)", () => {
  it.each([
    ["/account", "/account"],
    ["//evil.com", "/dashboard"],
    ["/\\evil.com", "/dashboard"],
    ["https://evil.com", "/dashboard"],
    [undefined, "/dashboard"],
  ])("%s -> %s", (input, out) => expect(safeRedirectPath(input)).toBe(out));
});
