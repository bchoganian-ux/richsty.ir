# Deployment — Rich Style

Status: **not deployed**. This guide prepares a production install; nothing here has been run on a real host yet.
Two targets: shared hosting with a Node.js app manager (cPanel "Setup Node.js App" / DirectAdmin "Node.js Selector",
both usually Phusion Passenger behind LiteSpeed/Apache) and a VPS (Linux + nginx + systemd).

## 1. Requirements
- Node.js **22 LTS or newer** (developed on 24). MariaDB **10.6+** (or MySQL 8) with `utf8mb4`.
- `mariadb-dump` / `mariadb` client programs and `tar` for backups.
- HTTPS certificate (Let's Encrypt via the panel or certbot). The app sets HSTS and `upgrade-insecure-requests` in production,
  so it must only be served over HTTPS.

## 2. Build the package (on the owner's PC)
```bash
npm ci
npm run typecheck
npm test
npm run build
npm run package
```
Result: `dist/richstyle/` (git-ignored) — `server.js`, `.next/`, the traced `node_modules`, `prisma/` (schema + migrations),
`.env.example`, these docs. It never contains `.env`, uploads, backups or test files (the script removes them if tracing pulled them in).
Zip that folder and upload it. Build on the same OS family as the host when possible: `sharp` and `@node-rs/argon2` ship native
binaries; a package built on Windows contains Windows binaries. For a Linux host either build on Linux (WSL, the VPS itself,
or CI) or run `npm install --os=linux --cpu=x64 sharp @node-rs/argon2` inside the package on the host.

## 3. Environment variables
Set them in the panel's "Environment variables" list (cPanel/DirectAdmin) or in a root-only env file (VPS, see §5).
Names only here; values are secrets — never commit or paste them.

| Name | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `mysql://USER:PASSWORD@HOST:3306/DBNAME`; dedicated DB user with rights on this database only |
| `NEXT_PUBLIC_SITE_URL` | yes | `https://richsty.ir` (canonical URLs, sitemap, OG). Baked in at build time too — build with the real value |
| `NODE_ENV` | yes | `production` |
| `PORT` / `HOSTNAME` | VPS | e.g. `3000` / `127.0.0.1` (Passenger sets the port itself) |
| `UPLOAD_DIR` | yes | absolute path **outside** the web root and outside the app folder, e.g. `/home/USER/richstyle-data/uploads` |
| `TOTP_ENCRYPTION_KEY` | yes | 32 random bytes, base64. Encrypts admin 2FA secrets. Back it up separately (password manager); losing or changing it breaks every 2FA enrollment |
| `IP_HASH_SALT` | recommended | random string; empty = no IP hash stored with contact messages |
| `TRUST_PROXY` | yes | number of reverse proxies in front of Node: `1` for Passenger/LiteSpeed or nginx, `0` if Node is reached directly |
| `PAYMENT_PROVIDER` | — | **leave empty** until a real gateway is integrated and contracted. `fake` only works against a `*_test` database, never on a real one |
| `LOG_LEVEL` | — | `info` |
| `BACKUP_DIR`, `BACKUP_RETENTION_DAYS`, `RESTORE_TEST_DB`, `MARIADB_BIN` | backups | see `docs/BACKUP.md` |
| `SEED_ADMIN_NAME`, `SEED_ADMIN_PHONE`, `SEED_ADMIN_PASSWORD` | first install only | used once by the seed; remove afterwards |

## 4. cPanel / DirectAdmin (shared hosting)
1. Create the database and user in the panel (MySQL Databases); give the user ALL privileges on that database only.
2. Create a folder outside `public_html`, e.g. `/home/USER/richstyle-app`, and upload + extract `dist/richstyle` there.
   Create `/home/USER/richstyle-data/uploads` (also outside `public_html`) and set `UPLOAD_DIR` to it.
3. "Setup Node.js App": Node 22+, application root `richstyle-app`, startup file `server.js`, mode Production,
   application URL = the domain. Add the environment variables from §3. Start the app.
4. Database migrations (`prisma migrate deploy`): the standalone package has no Prisma CLI. Either
   - from the owner's PC: `DATABASE_URL=<remote url> npx prisma migrate deploy` (only if the host allows remote MySQL, ideally via SSH tunnel), or
   - on the host (SSH / panel terminal), in a separate tools folder with the full source: `npm ci && npx prisma migrate deploy`.
   Run the seed (`npm run db:seed`) once on a fresh database the same way, then remove the `SEED_ADMIN_*` variables.
5. HTTPS: issue the certificate in the panel (AutoSSL / Let's Encrypt) and force HTTPS redirect.
6. Backups: the backup scripts need the full source + dev dependencies (`tsx`). Use the tools folder from step 4 and a panel cron job:
   `cd /home/USER/richstyle-tools && npm run backup >> /home/USER/richstyle-data/backup.log 2>&1` (daily, at night).
   If the host gives no SSH/Node in cron, use the panel's own backup feature for the database + the `richstyle-data` folder,
   and still copy one backup per week off the server.
7. Restart after every change of environment variables (panel "Restart" button or `touch tmp/restart.txt`).

## 5. VPS (Ubuntu + nginx + systemd)
1. Install Node 22+, MariaDB, nginx, certbot. Create a system user `richstyle` (no login shell).
2. Database: `CREATE DATABASE richstyle CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;` + a dedicated user with rights on it only.
3. App in `/srv/richstyle/app` (extracted package), data in `/srv/richstyle/data/uploads`, backups in `/srv/richstyle/backups`,
   all owned by `richstyle`. Env file `/etc/richstyle.env` (mode 600, root-owned) with the variables from §3, `HOSTNAME=127.0.0.1`.
4. systemd unit `/etc/systemd/system/richstyle.service`:
   ```ini
   [Service]
   User=richstyle
   WorkingDirectory=/srv/richstyle/app
   EnvironmentFile=/etc/richstyle.env
   ExecStart=/usr/bin/node server.js
   Restart=on-failure
   NoNewPrivileges=true
   [Install]
   WantedBy=multi-user.target
   ```
5. nginx: `proxy_pass http://127.0.0.1:3000;` with `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`,
   `proxy_set_header X-Forwarded-Proto $scheme;`, `client_max_body_size 8m;` (uploads are capped at 5 MB, actions at 6 MB).
   `TRUST_PROXY=1`. HTTPS with `certbot --nginx`; redirect port 80 to 443.
6. Migrations: from a source checkout on the VPS (`/srv/richstyle/tools`, `npm ci`): `npx prisma migrate deploy` before starting a new version.
7. Backups: `crontab -u richstyle -e` → `30 2 * * * cd /srv/richstyle/tools && npm run backup >> /srv/richstyle/backups/backup.log 2>&1`,
   plus a weekly `npm run backup:verify` and an off-server copy (rsync/rclone).

## 6. After every deploy
- Health check: `GET /api/health` → `200 {"status":"ok","db":"ok"}`. Point an uptime monitor at it (it returns no versions or hosts).
- Log in as admin, open `/admin/system` (status page: DB, uploads folder, last backup, payment provider).
- `npm run finance:reconcile` (from the tools folder) must report no problems.
- Check the response headers once: `Content-Security-Policy` with a nonce, `Strict-Transport-Security`, `X-Frame-Options: DENY`.

## 7. Updating and rollback
1. `npm run backup` (database + uploads) before every update.
2. Upload the new package to a NEW folder (e.g. `richstyle-app-2026-11-05`), keep the old one.
3. Run `prisma migrate deploy` from the tools folder updated to the new version. Migrations are additive in this project
   so far; if a release ever contains a destructive migration it will be stated in the release notes.
4. Point the Node app (panel application root / systemd `WorkingDirectory`) to the new folder and restart.
5. Rollback: point back to the old folder and restart. If the new migration must also be undone, restore the backup from step 1
   into a new database (`docs/BACKUP.md`, "Restoring for real") and switch `DATABASE_URL` — never drop the live database blindly.

## 8. Secrets handling
- `.env` / panel variables only; never in git, never in the package (the package script deletes any `.env*` except `.env.example`).
- `TOTP_ENCRYPTION_KEY` must survive restores: backups do not contain it on purpose. Store it in a password manager.
- If a secret leaks: rotate it (DB password, `IP_HASH_SALT`; for `TOTP_ENCRYPTION_KEY` admins must re-enroll 2FA), then review the audit log.

## 9. Known limits (not blockers for a first install, see PROJECT_STATUS release checklist)
- No real payment gateway; online payment stays off (`PAYMENT_PROVIDER` empty), admins record salon payments manually.
- No SMS/email delivery; notifications are in-app only.
- Rate limits are stored in the database (portable to shared hosting; no Redis needed).
