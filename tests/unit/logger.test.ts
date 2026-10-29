import { describe, expect, it } from "vitest";
import { redact } from "@/lib/logger";

describe("redact", () => {
  it("hides secret-looking keys at any depth", () => {
    expect(redact({ phone: "0912", password: "x", nested: { token: "t", ok: 1 }, list: [{ apiKey: "k" }] })).toEqual({
      phone: "0912",
      password: "[redacted]",
      nested: { token: "[redacted]", ok: 1 },
      list: [{ apiKey: "[redacted]" }],
    });
  });
});
