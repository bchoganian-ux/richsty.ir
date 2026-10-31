import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { healthCheck, lastBackup, systemStatus } from "@/lib/system/status";
import { GET } from "@/app/api/health/route";

const dir = mkdtempSync(path.join(tmpdir(), "rs-backups-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("health + system status", () => {
  it("health check pings the database", async () => {
    expect(await healthCheck()).toMatchObject({ ok: true, db: "ok" });
  });

  it("/api/health answers 200 with no secrets, versions or hosts", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["db", "status", "time"]);
    expect(body).toMatchObject({ status: "ok", db: "ok" });
    const text = JSON.stringify(body);
    for (const secret of [process.env.DATABASE_URL ?? "", "localhost", "version", "node"]) if (secret) expect(text).not.toContain(secret);
  });

  it("last backup = newest correctly named archive; none → null", async () => {
    expect(await lastBackup(dir)).toBeNull();
    writeFileSync(path.join(dir, "richstyle-20261029-020000.tar.gz"), "a");
    writeFileSync(path.join(dir, "richstyle-20261030-020000.tar.gz"), "abc");
    writeFileSync(path.join(dir, ".richstyle-20261031-020000.tar.gz.partial"), "x"); // unfinished: ignored
    writeFileSync(path.join(dir, "notes.txt"), "x");
    const b = await lastBackup(dir);
    expect(b).toMatchObject({ name: "richstyle-20261030-020000.tar.gz", bytes: 3 });
    expect(b!.time.toISOString()).toBe("2026-10-30T02:00:00.000Z");
  });

  it("system status reports DB, app version and upload usage", async () => {
    const s = await systemStatus();
    expect(s.health.ok).toBe(true);
    expect(s.app.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(s.uploads.private.files).toBeGreaterThanOrEqual(0);
    expect(typeof s.migration).toBe("string");
  });
});
