import { describe, expect, it } from "vitest";
import { clientIp, trustedProxyHops } from "@/lib/request-ip";
import { safeRedirectPath } from "@/lib/validation";

describe("client IP behind proxies (TRUST_PROXY)", () => {
  it("takes the entry added by our proxy (rightmost), never the client-forged leftmost one", () => {
    expect(clientIp("6.6.6.6, 203.0.113.9", null, 1)).toBe("203.0.113.9"); // client forged 6.6.6.6
    expect(clientIp("203.0.113.9", null, 1)).toBe("203.0.113.9");
    expect(clientIp("6.6.6.6, 203.0.113.9, 10.0.0.2", null, 2)).toBe("203.0.113.9"); // CDN + nginx
    expect(clientIp(null, "198.51.100.4", 1)).toBe("198.51.100.4");
    expect(clientIp("2001:db8::1", null, 1)).toBe("2001:db8::1");
  });
  it("TRUST_PROXY=0 ignores forwarding headers; junk values are rejected", () => {
    expect(clientIp("6.6.6.6", "7.7.7.7", 0)).toBeNull();
    expect(clientIp("<script>", null, 1)).toBeNull();
    expect(trustedProxyHops(undefined)).toBe(1);
    expect(trustedProxyHops("2")).toBe(2);
    expect(trustedProxyHops("0")).toBe(0);
    expect(trustedProxyHops("abc")).toBe(1);
  });
});

describe("open redirect protection", () => {
  it.each([
    ["/account/orders?x=1#a", "/account/orders?x=1#a"],
    ["/blog/%2F%2Fevil", "/blog/%2F%2Fevil"],
    ["//evil.com", "/dashboard"],
    ["/\\evil.com", "/dashboard"],
    ["/\t/evil.com", "/dashboard"], // browsers strip the tab → //evil.com
    ["/\n/evil.com", "/dashboard"],
    ["/ok\\..\\evil", "/dashboard"],
    ["https://evil.com", "/dashboard"],
    ["javascript:alert(1)", "/dashboard"],
    ["/" + "a".repeat(600), "/dashboard"],
  ])("%j -> %s", (input, out) => expect(safeRedirectPath(input)).toBe(out));
});
