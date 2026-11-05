# DEVELOPMENT_LOG — Rich Style

## 2026-10-28 — Phase Zero (audit + docs)
- Inspected cloud workspace: empty. Checked GitHub: no Rich Style repo (only unrelated private repos `nicad`, `nicadweb`).
- Owner's Windows PC linked but not inspected (no folder shared; awaiting permission).
- Owner chose project location `Documents\richsty.ir`; folder created with the 4 docs.
- Found unrelated `Documents\mywebsite` (Next.js 16 + Prisma + MariaDB); read-only check, untouched.
- Proposed stack: Option A Next.js + Prisma + MariaDB (recommended) or Option B Laravel + Filament; Persian RTL; integer Rials; append-only ledger.
- Created CLAUDE.md, PROJECT_STATUS.md, PROJECT_ARCHITECTURE.md, DEVELOPMENT_LOG.md.
- Tests: none (no code). Status: waiting for owner approval of Phase One and decisions in PROJECT_STATUS.md.

## 2026-10-28 — Phase One (foundation)
- Owner approved Phase One; defaults applied: Next.js + Prisma + MariaDB, Persian-only, local git only, localhost first (like nicad).
- Built skeleton, schema + init migration, phone+password auth with DB sessions (argon2id), 3 roles + guards, role dashboards (shells),
  header/footer, design tokens, light/dark theme without flash, error pages, logger, security headers, DB rate limits, audit log, admin seed.
- Tests (cloud): Vitest 31/31, Playwright 21/21, tsc clean, npm audit 0. Not yet run on the owner's PC.
- Password reset blocked on SMS provider; admin 2FA moved to Phase Three.

## 2026-10-28 — Phase One on the owner's PC
- Installed MariaDB 11.4.13 (owner ran choco), created DBs/user, .env, seeded admin. Unit 31/31, build OK, E2E 21/21. Local git, commit `fe207c1`.
- README: added GRANT for Prisma shadow DBs; owner ran it; `migrate dev` verified.

## 2026-10-29 — Phase 2A (CMS settings + menus) — paused
- Migration `cms_settings_menus` applied (dev + test DB). CMS schema/queries/service/actions, admin layout + /admin/settings + /admin/menus, DB-driven header/footer/metadata, seed defaults (not yet run on dev DB).
- Unit tests 70/70, tsc clean. E2E specs, build and e2e run still to do. Paused at owner request; see PROJECT_STATUS.md.

## 2026-10-30 — Phase 2A finished
- Ran idempotent seed on dev DB (default HEADER/FOOTER menus created; admin already existed).
- Added e2e `admin-cms.spec.ts` (settings → footer, header menu item → header, invalid phone / `javascript:` link rejected, customer/stylist no access, guest → login) and `admin-responsive.spec.ts` (admin pages, light + dark, desktop + mobile, no horizontal scroll); shared `tests/e2e/helpers.ts`.
- Results: unit 70/70, tsc clean, build OK, e2e 41/41. Committed locally "Phase 2A: CMS settings and menus". Phase 2B not started.

## 2026-10-30 — Phase 2B (public pages + content management)
- Owner approved 2B. Migration `cms_pages`; secure image upload (sharp, magic bytes, WebP re-encode, /media route); admin pages for pages, home sections, team, badges, contact messages; public home, about, team, contact and /p/[slug]; footer legal links + badges; per-page SEO, sitemap, robots; idempotent seed (placeholders + legal drafts, run on dev DB).
- Fixed `.gitignore` (`uploads/` -> `/uploads/`) so `src/lib/uploads` is tracked.
- Results: unit 114/114, tsc clean, build OK, e2e 69/69. Checkpoint commits per block + final "Phase 2B: public pages and content management". Phase Three not started.

## 2026-10-30 — Phase Three (users, roles, dashboards)
- Owner approved Phase Three. Migration `users_admin`; admin user management (/admin/users, create with one-time temp password, edit, role, activate/deactivate, soft delete, password reset) with self-protection and a locked last-super-admin invariant; audit viewer /admin/audit; self-service profile + change password + forced change; optional admin TOTP 2FA (encrypted secret, recovery codes, pending login challenge) with banner; sidebar dashboards for admin/customer/stylist with phase-named empty states; admin user metrics.
- Generated TOTP_ENCRYPTION_KEY into .env (not printed); owner's admin account untouched.
- Results: unit 138/138, tsc clean, build OK, e2e 106/106. Checkpoint commits per block + final "Phase 3: users, roles and dashboards". Phase Four not started.

## 2026-10-30 — Phase Four (catalog, booking, shop orders)
- 4A: catalog migration; admin CRUD for service/product categories, services (+ stylists, images), packages, products; public /services, /packages, /shop (+ details), featured services on home, sitemap; no catalog data seeded.
- 4B: booking migration; schedules, availability, booking with stylist-row lock at READ COMMITTED (found and fixed: REPEATABLE READ snapshot let parallel bookings through), state machine, private photos, /book flow, customer/stylist/admin booking pages, booking settings.
- 4C: shop orders migration; server cart, atomic checkout with conditional stock decrement, order state machine with one-time restock, customer order tracking, admin order management.
- Fixes found by tests: catalog delete actions turned "forbidden" into a form error (role check now first); test DB wipe now in one transaction; upload deletion cleans both folders; policy message uses Persian digits.
- Results: unit 207/207, tsc clean, build OK, e2e 162/162. Checkpoint commits per block + final "Phase 4: catalog, booking and orders". Phase Five not started.

## 2026-10-31 — Phase Five (payments, wallets, ledger; rules pending)
- Owner approved Phase Five but has not decided gateway, commission, refund/penalty rules or withdrawals: built provider-agnostic, rule-configurable infrastructure, all rules off by default.
- 5A ledger + wallets + reconcile script; 5B gateway interface + fake adapter + verified callback flow + manual payments with reason; 5C settlements, refunds, adjustments/reversals; 5D customer/stylist wallets and admin finance pages with CSV export.
- Fixed along the way: payment labels imported from a client module rendered empty on the booking page; payment callback redirected to the configured site URL instead of the request origin; fake gateway now uses a plain POST route (full-page redirects like a real provider).
- Results: unit 234/234, tsc clean, build OK, e2e 178/178, reconcile OK. Checkpoint commits per block + final "Phase 5: payments, wallets and ledger (rules pending)". Phase Six not started.

## 2026-10-31 — Phase Six (support tickets + notifications)
- Owner approved Phase Six. Migration `support`; ticket permission matrix + service (routing by booking stylist, internal notes, attachments, events, archive-only retention), customer/stylist/admin ticket pages, ticket categories; in-transaction notifications for booking/order/payment/refund/settlement/ticket events, header bell + notifications page; disabled SMS/email channel adapters. Finance rules unchanged (decisions still open).
- Results: unit 245/245, tsc clean, build OK, e2e 197/197. Commits per block + final "Phase 6: support tickets and notifications". Phase Seven not started.

## 2026-10-31 — Phase Seven (consent-aware portfolio + blog)
- Owner approved Phase Seven. Migration `portfolio_blog`; versioned consent with opt-in/withdraw + audit, auto drafts on completion, publish with consent re-check and re-encoded public copies, withdrawal takedown, manual entries with declaration, admin portfolio/settings pages, public /portfolio + detail slider, home carousel + latest posts, blog (taxonomy, posts, public list/detail with JSON-LD, sitemap).
- Fixed along the way: blog public query had an out-of-range date filter; auto-publish used a fake "system" uploader id (actor now nullable); intermittent unit failure traced to a MariaDB deadlock on parallel first-time wallet creation → finance transactions retry on P2034.
- Results: unit 256/256 (4 consecutive green runs), tsc clean, build OK, e2e 215/215. Commits per block + final "Phase 7: consent-aware portfolio and blog". Phase Eight not started.

## 2026-10-30 — Portfolio: unpublish instead of delete (owner rule)
- Owner: without (or after withdrawn) consent an entry must not be deleted, only not published. Withdrawal, lowered scope and admin unpublish now hide the public copies (row → PRIVATE in the transaction, files moved out of the public folder) instead of deleting them; a new consent allows the admin to republish with the same copies; short cache for portfolio images. Unit tests updated (+1).

## 2026-10-31 — Phase Eight (reports, backups, SEO, performance)
- Owner approved Phase Eight. 8A reports (Tehran ranges, verified revenue/refunds/net, settlements, wallet liability, shop, tickets, registrations, CSV) + report indexes; 8B backup/restore/restore-test scripts with main-DB guard + docs/BACKUP.md; 8C SEO (canonicals, OG/Twitter, default OG image, HairSalon JSON-LD from real settings only, portfolio in sitemap, heading/alt checks); 8D tagged public read cache, srcset images, /api/health, admin system status, bundle-size and EXPLAIN review.
- Found along the way: the dump's LOCK TABLES / ALTER statements need privileges the app user lacks on a new database → dumps use --skip-add-locks; the restore-test database still needs one GRANT by the owner (root). Portfolio share images use the default image on purpose (consent can be withdrawn; social caches cannot).
- Results: unit 277/277, tsc clean, build OK, e2e 225/225, backup + restore test OK (e2e data: 463 rows, ledger consistent). Commits per block + final "Phase 8: reports, backups, SEO and performance". Phase Nine not started.

## 2026-11-01 — Phase Nine (security review + release preparation, no deploy)
- Owner approved Phase Nine without deployment, paused, then resumed. 9A authorization inventory test, trusted-proxy client IP, stricter open-redirect check, sharp 0.35.5; 9B nonce CSP (`src/proxy.ts`) + HTTP 403 via `forbidden()`; 9C cross-phase journey e2e (`journeys.spec.ts`); 9D `npm run package` (dist/richstyle) + docs/DEPLOYMENT.md; docs/SECURITY_REVIEW.md; release checklist in PROJECT_STATUS.
- Found along the way: standalone file tracing copied `.env` and all sources into the output → package script uses an allowlist; tracing copied sharp's `.node` without its libvips DLLs (500 on every page in the packaged server) → native packages copied whole. Logger does not redact phone numbers (no call site logs them; documented).
- Results: tsc clean, unit 293/293, build OK, e2e 229/229 + journeys 5/5, packaged server ran on port 3200 against the dev DB (health OK, pages OK, login OK) and was stopped; backup OK; restore test blocked by the missing GRANT. Commit "Phase 9: security review and release preparation".

## 2026-11-01 — Stylist unavailable times (owner-approved extra feature)
- Extended Phase 4B instead of duplicating: one-off ranges stay in `StylistTimeOff`; new `StylistRecurringBlock` (daily / weekly / monthly by Jalali day / monthly nth-or-last weekday, optional start/end dates, private note). Pure rules in `src/lib/booking/recurrence.ts`; availability and the booking transaction exclude both; block creation takes the same stylist row lock as bookings; overlaps with active bookings need explicit confirmation (nothing cancelled) and notify admins in-app. UI card in /stylist/schedule and /admin/schedules.
- Results: tsc clean, unit 305/305, build OK, e2e 238/238. Commit "Stylist unavailable times (one-off and recurring)".

## 2026-11-01 — Backup verify without root
- The owner has no MariaDB root password, so the restore-test GRANT is impossible. `backup:verify` now defaults to the test database (`richstyle_test`, app user already owns it), empties it before and after, still refuses the main DB. Result: 58 tables, 43 rows, counts match, ledger consistent; unit 305/305 and the unavailability e2e spec pass afterwards.

## 2026-11-02 — Owner's 15 services, optional price/duration, service icons
- Migration `service_optional_price_icon` (price/duration nullable, `Service.icon`; table name fixed to `Service` for Linux hosts). Empty price/duration shows «تعیین نشده» and is never bookable. Icon allow-list extended; icon picker in the admin service form; icons on public cards/page/home. `npm run catalog:add-services` added the owner's 15 services to the main DB (idempotent; «گیریم داماد» → «گریم داماد»).
- Found: two older migrations use lowercase table names (Windows-generated) — must be handled before a Linux deploy (recorded in PROJECT_STATUS).
- Results: tsc clean, unit 307/307, build OK, e2e 239/239.

## 2026-11-05 — Owner update (Word file): catalog prices, three stylists, senior stylist panel
- Catalog: 17 active services with prices (toman ×10) and durations, renames, 6 new, 4 retired (deactivated, not deleted); thinner icons. Owner updates: بوتاکس مو 40 min / 1,500,000 toman, offered by all stylists; Arash's phone corrected to 09000000001.
- Stylists: آرش فرزادفر (senior, all services), حامد محمدی, اروین احمدی — accounts with temporary passwords (file outside the project), published team profiles with photos from the Word file, service assignments. No weekly hours given → not bookable yet.
- Senior stylist: `User.isSeniorStylist` flag (migration), `/stylist/senior/*` read-only views (all bookings, schedules + unavailable times, orders, accounting), «رزرو تایم‌های من» = own bookings; admin toggle (audited). Fixed a hydration bug in the unavailability date pickers found by the full e2e run.
- Results: tsc clean, unit 309/309, build OK, e2e 252/252.

## 2026-11-05 — Cooperation requests («همکاری با ما»)
- Owner: senior stylist approves/rejects cooperation requests; approval creates the account automatically. Public /careers form (private photos, honeypot, rate limits), statuses with staff note, notifications to admins + senior stylists, approval transaction (STYLIST account with one-time temp password, services, unpublished team profile, duplicate-phone refusal), profile publish, admin + senior pages, audit.
