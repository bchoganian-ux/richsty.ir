// npm run backup:restore -- <archive> --target <database> [--uploads-dir <folder>]
// Restores a backup archive into <database> (created if missing; its tables are replaced).
// The MAIN database (from DATABASE_URL) is refused unless BOTH --i-understand and --confirm <main db name> are given.
// Uploads are only extracted with --uploads-dir; the live UPLOAD_DIR also needs --i-understand.
import "dotenv/config";
import path from "node:path";
import { checkRestoreTarget, parseArgs, parseDbUrl } from "./backup-lib";
import { clientFor, compareCounts, restoreArchive, tableCounts } from "./backup-db";

const root = path.resolve(import.meta.dirname, "..");

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const cfg = parseDbUrl(url);
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const file = positional[0];
  if (!file) throw new Error("Usage: npm run backup:restore -- <archive> --target <database> [--uploads-dir <folder>]");
  const target = typeof flags.target === "string" ? flags.target : undefined;
  const iUnderstand = flags["i-understand"] === true;
  const refused = checkRestoreTarget({ target, mainDb: cfg.database, iUnderstand, confirm: typeof flags.confirm === "string" ? flags.confirm : undefined });
  if (refused) {
    console.error(refused);
    process.exitCode = 3;
    return;
  }
  const uploadsDir = typeof flags["uploads-dir"] === "string" ? path.resolve(flags["uploads-dir"]) : undefined;
  if (uploadsDir && uploadsDir === path.resolve(root, process.env.UPLOAD_DIR || "uploads") && !iUnderstand) {
    console.error("REFUSED: --uploads-dir is the live UPLOAD_DIR. Add --i-understand to overwrite live files.");
    process.exitCode = 3;
    return;
  }
  console.log(`Restoring ${path.basename(file)} into database "${target}"${uploadsDir ? ` and files into ${uploadsDir}` : ""}…`);
  const manifest = await restoreArchive({ file, target: target!, cfg, uploadsDir });
  const db = clientFor(cfg, target);
  try {
    const problems = compareCounts(manifest.tables, await tableCounts(db, target!));
    if (problems.length) {
      console.log(`Restored, but row counts differ from the manifest${manifest.countsExact ? "" : " (manifest counts were approximate)"}:`);
      for (const p of problems) console.log(`  ${p}`);
      process.exitCode = manifest.countsExact ? 2 : 0;
    } else console.log(`OK: ${Object.keys(manifest.tables).length} tables restored; row counts match the backup (${manifest.createdAt}).`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(`RESTORE FAILED: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
