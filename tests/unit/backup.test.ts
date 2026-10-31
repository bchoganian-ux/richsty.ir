import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { backupName, backupTime, checkBackupDir, checkRestoreTarget, expiredBackups, parseArgs, parseDbUrl } from "../../scripts/backup-lib";
import { compareCounts } from "../../scripts/backup-db";

const root = path.resolve(import.meta.dirname, "../..");

describe("backup helpers", () => {
  it("parses DATABASE_URL incl. encoded passwords and params", () => {
    expect(parseDbUrl("mysql://rs:p%40ss%3Aw%2Fd@db.local:3307/richstyle?connectionLimit=5")).toEqual({ host: "db.local", port: 3307, user: "rs", password: "p@ss:w/d", database: "richstyle" });
    expect(parseDbUrl("mariadb://u:x@localhost/richstyle").port).toBe(3306);
    expect(() => parseDbUrl("mysql://u:x@localhost/")).toThrow();
  });

  it("restore guard: refuses the main database unless --i-understand AND --confirm <name>", () => {
    const main = "richstyle";
    expect(checkRestoreTarget({ target: undefined, mainDb: main, iUnderstand: false, confirm: undefined })).toMatch(/--target/);
    expect(checkRestoreTarget({ target: "richstyle", mainDb: main, iUnderstand: false, confirm: undefined })).toMatch(/REFUSED.*main database/);
    expect(checkRestoreTarget({ target: "richstyle", mainDb: main, iUnderstand: true, confirm: undefined })).toMatch(/REFUSED/);
    expect(checkRestoreTarget({ target: "richstyle", mainDb: main, iUnderstand: false, confirm: "richstyle" })).toMatch(/REFUSED/);
    expect(checkRestoreTarget({ target: "richstyle", mainDb: main, iUnderstand: true, confirm: "richstyle_x" })).toMatch(/REFUSED/);
    expect(checkRestoreTarget({ target: "richstyle", mainDb: main, iUnderstand: true, confirm: "richstyle" })).toBeNull();
    expect(checkRestoreTarget({ target: "richstyle_restore_test", mainDb: main, iUnderstand: false, confirm: undefined })).toBeNull();
    for (const bad of ["x`; DROP DATABASE richstyle; --", "a b", "db-name", "", "x".repeat(65)]) expect(checkRestoreTarget({ target: bad, mainDb: main, iUnderstand: true, confirm: bad })).not.toBeNull();
  });

  it("BACKUP_DIR must be outside web-served folders", () => {
    const up = path.join(root, "uploads");
    expect(checkBackupDir(path.join(root, "public", "b"), root, up)).toMatch(/REFUSED/);
    expect(checkBackupDir(path.join(root, ".next"), root, up)).toMatch(/REFUSED/);
    expect(checkBackupDir(path.join(up, "public"), root, up)).toMatch(/REFUSED/);
    expect(checkBackupDir(path.join(root, "..", "richstyle-backups"), root, up)).toBeNull();
  });

  it("names, retention (never the newest), args, count comparison", () => {
    const n = backupName(new Date("2026-10-31T08:09:10.500Z"));
    expect(n).toBe("richstyle-20261031-080910.tar.gz");
    expect(backupTime(n)!.toISOString()).toBe("2026-10-31T08:09:10.000Z");
    expect(backupTime("other.tar.gz")).toBeNull();
    const now = new Date("2026-10-31T12:00:00Z");
    const names = ["richstyle-20261001-000000.tar.gz", "richstyle-20261020-000000.tar.gz", "richstyle-20261030-000000.tar.gz", "notes.txt"];
    expect(expiredBackups(names, now, 14)).toEqual(["richstyle-20261001-000000.tar.gz"]);
    expect(expiredBackups(["richstyle-20200101-000000.tar.gz"], now, 1)).toEqual([]); // the only (newest) backup is kept
    expect(parseArgs(["a.tar.gz", "--target", "db1", "--i-understand", "--confirm=db1"])).toEqual({ positional: ["a.tar.gz"], flags: { target: "db1", "i-understand": true, confirm: "db1" } });
    expect(compareCounts({ A: 1, B: 2 }, { A: 1, B: 3, C: 0 })).toEqual(["B: expected 2, restored 3", "C: not in the backup manifest"]);
  });

  it("the restore command itself refuses the main database (exit 3, nothing restored)", () => {
    const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL!;
    const r = spawnSync(process.execPath, [path.join(root, "node_modules/tsx/dist/cli.mjs"), path.join(root, "scripts/backup-restore.ts"), "missing.tar.gz", "--target", parseDbUrl(url).database], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: url },
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(r.status).toBe(3);
    expect(r.stderr).toMatch(/REFUSED.*main database/);
  });
});
