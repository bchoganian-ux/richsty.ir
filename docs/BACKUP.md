# Backups — Rich Style

## What is backed up
`npm run backup` writes ONE archive: `<BACKUP_DIR>/richstyle-YYYYMMDD-HHMMSS.tar.gz` (time in UTC), containing:

| File | Content |
|---|---|
| `db.sql` | `mariadb-dump --single-transaction` of the main database (from `DATABASE_URL`): all tables, routines, triggers. Consistent snapshot without locking the site. |
| `manifest.json` | creation time, database name, app version, latest migration, row count per table, number of upload files. Used by the restore test. |
| `private/` | private uploads (booking photos, ticket attachments, portfolio originals and hidden portfolio copies) |
| `public/` | public uploads (team, catalog, blog, published portfolio copies) |

NOT in the archive (keep these separately, see "Secrets"): the `.env` file, the code (it is in git), `node_modules`, the build.

The archive is written under a temporary name and renamed only when complete, so a half-written file never looks like a backup.

## Settings (`.env`)
| Key | Default | Meaning |
|---|---|---|
| `BACKUP_DIR` | `../richstyle-backups` (next to the project folder) | Where archives go. Must be OUTSIDE the web root: the script refuses `public/`, `.next/` and the uploads folders. |
| `BACKUP_RETENTION_DAYS` | `14` | After a successful backup, archives older than this are deleted. The newest archive is never deleted. |
| `RESTORE_TEST_DB` | empty = the automated-test database from `TEST_DATABASE_URL` (name must end in `_test`), else `richstyle_restore_test` | Database the restore test restores into. Never the main database. The test database is emptied before and after the check (tests rebuild it with migrations), so no copy of real data stays there. |
| `MARIADB_BIN` | empty | Folder with `mariadb-dump` / `mariadb` if they are not on PATH (e.g. `C:\Program Files\MariaDB 11.4\bin`). |

Requirements: `mariadb-dump` and `mariadb` client programs, `tar` (built into Windows 10+, Linux and normal cPanel/DirectAdmin
hosts). Credentials are passed through a temporary option file that is deleted at once; they never appear on the command line or in the output.

## Commands
```bash
npm run backup                                   # create a backup now
npm run backup:verify                            # restore test of the latest backup (see below)
npm run backup:verify -- path/to/archive.tar.gz  # restore test of a specific archive
npm run backup:restore -- path/to/archive.tar.gz --target some_database [--uploads-dir some/folder]
```

### Restore test (do this regularly)
`npm run backup:verify` restores the latest archive into `RESTORE_TEST_DB`, compares every table's row count with the manifest
and runs the ledger reconciliation (wallet balances = sum of entries; every transaction sums to zero) on the restored copy.
It never touches the main database or the uploads. Exit code 0 = verified.

No extra database rights are needed on the owner's PC: by default the restore goes into the test database
(`richstyle_test`), which the app user already owns. On a host without a test database, create a separate database for it
(cPanel/DirectAdmin: `<prefix>_restore_test` in the panel, add the app user to it) and set `RESTORE_TEST_DB`. On MariaDB as root
the equivalent is: ``GRANT ALL PRIVILEGES ON `richstyle_restore_test`.* TO 'richstyle'@'localhost';``

### Restoring for real (disaster recovery)
1. Stop the app (so nothing writes during the restore).
2. Take a fresh backup of the current state first (`npm run backup`), even if it is broken — it may still be needed.
3. Restore into a NEW database first and check it: `npm run backup:restore -- <archive> --target richstyle_restored`.
4. Either point `DATABASE_URL` to the restored database, or restore into the main database. The main database is refused unless
   you add both flags: `--i-understand --confirm <main database name>`.
5. Files: `--uploads-dir <folder>` extracts `private/` and `public/` there. Restoring into the live `UPLOAD_DIR` also needs `--i-understand`.
6. Make sure the `.env` secrets are the SAME as when the backup was made (see below), start the app, run `npm run finance:reconcile`.
7. If the backup is from an older app version, deploy that version or run `npm run db:deploy` (migrations) after restoring.

## Suggested frequency and storage
- Database + files: **daily** (at night), plus a manual backup before every update/migration.
- Keep 14 daily archives on the server (`BACKUP_RETENTION_DAYS=14`) and copy at least **one per week off the server**
  (another computer, cloud storage). A backup that lives only on the same server is lost with that server.
- Run `npm run backup:verify` at least **once a month** and after changing the backup setup.

## Scheduling (not set up automatically)
Windows Task Scheduler (on a Windows server/PC):
1. Task Scheduler → Create Task → "Run whether user is logged on or not".
2. Trigger: Daily, 03:00.
3. Action: Program `C:\Windows\System32\cmd.exe`, arguments `/c npm.cmd run backup >> C:\richstyle-backups\backup.log 2>&1`,
   "Start in" = the project folder.

Linux / cPanel cron (`crontab -e`, or cPanel → Cron Jobs):
```
0 3 * * * cd /home/USER/richstyle && npm run backup >> /home/USER/richstyle-backups/backup.log 2>&1
0 4 1 * * cd /home/USER/richstyle && npm run backup:verify >> /home/USER/richstyle-backups/verify.log 2>&1
```
Check the log (or the "System status" admin page, which shows the time of the latest backup) — a backup job that fails silently is worse than none.

## Secrets (store separately and securely)
The archive does not contain `.env`. Without these values a restored database is partly unusable, so keep a copy of them in a
password manager or another secure place (NOT next to the backups):
- `TOTP_ENCRYPTION_KEY` — needed to read admins' two-factor secrets. If lost, 2FA must be reset for every admin.
- `IP_HASH_SALT` — used for hashed IPs (consents, rate limits); a new salt only breaks comparisons with old hashes.
- `DATABASE_URL` / database password, payment gateway credentials (when configured), SMS provider keys (later).

## Encryption (optional, recommended for off-server copies)
The archive contains customer data (names, phone numbers, booking photos). Archives on the server are protected by the server's
file permissions; before copying one off the server, encrypt it, e.g. `7z a -p -mhe=on backup.7z richstyle-….tar.gz` (Windows, 7-Zip AES-256)
or `gpg -c richstyle-….tar.gz` (Linux). Keep that passphrase with the secrets above.

## Limitations
- Row counts in the manifest are exact when nothing was written during the dump; otherwise the script says they are approximate
  (the dump itself is still consistent).
- Upload files are copied as they are at the moment of archiving (after the DB dump); a file uploaded in between may be in the
  archive without its row — harmless.
- Restoring the database does not remove extra files in the target uploads folder.
- Very large upload folders make the archive large; then consider a separate incremental file backup (e.g. rsync) for `uploads/`.
