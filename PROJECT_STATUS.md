# PROJECT_STATUS — Rich Style Mashhad (Multi-Salon Marketplace)

Last updated: 2026-12-15 · Current phase: **Multi-Salon Mashhad Marketplace expansion done (NO deploy)**. See [`PROJECT_HANDOFF.md`](./PROJECT_HANDOFF.md) for the complete up-to-date AI handoff guide (architecture, schema, roles, monetization, seed accounts, routes).

## Multi-Salon Marketplace Expansion (2026-12-15)
- Migration `20261215180601_multi_salon_platform`: `Role.SALON_OWNER`, `Salon` (`MEN` / `WOMEN`, Mashhad neighborhoods, per-salon platform commission override, default stylist commission), `User.salonId` + `User.lineTitle`, `SubscriptionPlan` (`WEEKLY` / `MONTHLY` / `YEARLY`), `SalonSubscription`, and `FinanceSetting` monetization toggles (`enableSubscriptions`, `enablePlatformCommission`, `platformCommissionPercent`).
- Public pages: `/salons` (Men/Women + Mashhad neighborhood + search), `/salons/[slug]`, `/register-salon`, enhanced `/book?salon=...`, and redesigned Marketplace Homepage (`/`).
- Salon Owner panel (`/salon/**`): dashboard, sub-stylist/line creation & per-stylist commission editor, salon services, salon bookings, subscription plans, salon settings.
- Super Admin controls: `/admin/salons` and `/admin/monetization` (toggle subscriptions and platform commission independently, manage weekly/monthly/yearly plans).
- Seed script: `npm run seed:marketplace` (4 Mashhad salons — 2 Men, 2 Women — 10 sub-stylists, commission splits, schedules, 3 plans, 4 before/after portfolio items, 4 blog posts, 4 shop products).

## Purpose
Premium barber/beauty salon platform for Rich Style (richsty.ir): public site + CMS,
booking with stylist workflow, customer/stylist/admin dashboards, wallets with an
auditable ledger, shop, consent-aware automatic before/after portfolio, tickets, blog.

## Decisions (owner approved Phase One on 2026-10-28; defaults applied where no answer was given)
- Stack: Next.js 16 + Prisma 7 + MariaDB + Tailwind 4 (same toolchain as the owner's nicad project).
- Language: Persian-only, RTL. Login identifier: Iranian mobile number + password.
- Workflow: run on localhost on the owner's PC first; transfer to hosting later via `standalone` build (like nicad).
- Git: local repository only for now; no GitHub repo created.
- Hosting type (shared vs VPS): still open; code stays portable (no Redis, DB-backed rate limits).

## Completed phases
- Phase Zero (audit, docs, plan) — 2026-10-28.
- Phase One (foundation) — 2026-10-28.
- Phase 2A (CMS settings + header/footer menus) — 2026-10-30.
- Phase 2B (public pages + admin-managed content) — 2026-10-30.
- Phase Three (users, roles, dashboards, admin 2FA) — 2026-10-30.
- Phase Four (catalog, scheduling + booking, shop orders) — 2026-10-30.
- Phase Five (payments, wallets, ledger; rules pending) — 2026-10-31 (finance decisions still open).
- Phase Six (support tickets + in-app notifications) — 2026-10-31.
- Phase Seven (consent-aware portfolio + blog) — 2026-10-31.
- Phase Eight (reports, backups, SEO, performance) — 2026-10-31.
- Phase Nine (security review + release preparation, no deploy) — 2026-11-01.

## Phase 2A — CMS settings + menus — DONE (2026-10-30)
| Area | Status | Notes |
|---|---|---|
| Migration `20261029211914_cms_settings_menus` | Implemented + tested | `SiteSetting` singleton + `MenuItem` (enum `MenuLocation` HEADER/FOOTER); applied to dev `richstyle` and `richstyle_test` |
| Seed defaults | Implemented + run on dev DB | idempotent; placeholder settings + HEADER "خانه" + FOOTER خانه/ورود/ثبت‌نام (no fake contact info, badges or testimonials) |
| Validation (Zod) | Implemented + tested | href "/path" or https only (blocks `//`, `/\`, `javascript:`, `data:`, `http:`); social https only; phone 11 digits from 0 (Persian digits OK); email; lengths; hours [] or 7 days, close > open |
| Cached reads | Implemented + tested | `unstable_cache` tags `cms:settings` / `cms:menus`, cleared by `updateTag` on every admin write; 300 s safety revalidate; DB-error fallback |
| /admin/settings | Implemented + tested | business info, hours editor, 6 social rows, footer text, SEO defaults |
| /admin/menus | Implemented + tested | per location: add/edit/delete (confirm), up/down, active, new tab, move between menus |
| Authorization | Implemented + tested | role check on every page and every action; customer/stylist see "no access"; guest → login |
| Audit log | Implemented + tested (unit) | cms.settings_updated, cms.menu_created/updated/deleted/reordered |
| Header / footer / metadata from CMS | Implemented + tested | footer trust-badge area left empty for 2B |
| Admin pages light/dark + mobile | Tested (e2e) | no horizontal scroll on desktop and Pixel 7, both themes |

Tests (owner's PC, 2026-10-30): unit **70/70** (31 old + 39 new), `tsc --noEmit` clean, `npm run build` OK,
e2e **41/41** (21 old + 20 new: `tests/e2e/admin-cms.spec.ts` 8, `tests/e2e/admin-responsive.spec.ts` 6 × desktop + 6 × mobile).

## Cooperation requests «همکاری با ما» — DONE (2026-11-05)
Migration `stylist_applications` (`StylistApplication`, `StylistApplicationPhoto`). Owner approved the design; approval creates the account automatically (owner: «همونطور خودکار باشه»).

| Area | Status | Notes |
|---|---|---|
| Public form `/careers` | Implemented + tested | name, mobile, specialties (active services), years of experience, description, up to 3 private photos (5 MB total, re-encoded, PRIVATE); honeypot; rate limits 3/hour per IP, 2/day per phone. Footer link + sitemap |
| Statuses | Implemented + tested | NEW → REVIEWING → APPROVED / REJECTED (rejected can be reopened); internal staff note; who/when recorded; audit `application.*` |
| Reviewers | Implemented + tested | active super admins and senior stylists (checked from the DB in every service call); both get an in-app notification per new request; normal stylists/customers/guests: 403 pages, 404 photos |
| Approve | Implemented + tested | one transaction: STYLIST account (name + phone from the form, random temp password shown ONCE to the approver, only the hash stored, must change at first login), chosen services assigned, team profile created UNPUBLISHED (bio = description). Refused if the phone already has an account (nothing created); parallel approvals of the same phone → one wins (unique index) |
| Publish profile | Implemented + tested | admin or senior stylist publishes the new stylist's team profile from the request page |
| Pages | Implemented + tested | `/admin/applications` (+ detail with link to the created user), `/stylist/senior/applications` (+ detail); light/dark + mobile in the responsive specs |
| Data minimisation | Implemented | `purgeOldRejectedPhotos(days)` deletes photos of long-rejected requests (for a future cron job; not scheduled yet) |
| SMS to applicants | Not implemented | no SMS provider yet; the salon calls the applicant |
| Found by e2e | Fixed | the one-time password disappeared when the page refreshed after approval (form replaced) → approval state kept in the parent review component |

Tests (owner's PC, 2026-11-05): `tsc --noEmit` clean, unit **314/314** (+5 applications), `npm run build` OK, e2e **264/264** (full run 261 + `flows-applications.spec.ts` 3 after its fixes; new pages in the responsive specs).

## Owner update from "ارش آپدیت سایت.docx" — catalog prices, stylists, senior stylist panel (2026-11-05)
Migration `20261105183320_senior_stylist` (`User.isSeniorStylist`).

| Area | Status | Notes |
|---|---|---|
| Catalog | Done (main DB) | `npm run catalog:add-services` (idempotent): 17 active services with duration + price (toman ×10 → rials): 11 updated/renamed (فیشیال پوست → فیشیال پوست عادی, ابرو مدل نچرال → ابرو, مدل های ژورنالی → مدل ژورنالی, مدل استایل ریش بلند → استایل ریش بلند), 6 new (فیشیال پوست ویژه, رنگ مدل نچرال, رنگ مدل فانتزی, پروتز سر, گریم داماد ویژه, ماساژ). بوتاکس مو = 40 min / 1,500,000 toman (owner's later update). «کرایتن» in the file saved as «کراتین» |
| Retired services | Done | not on the new list → deactivated (kept, not deleted): ابرو مدل فانتزی, فر مو سه ماهه (the file lists «فرموی موقت» twice — ask the owner whether the second line meant فر مو سه ماهه), ترمیم مو, ترمیم مو های آسیب دیده |
| Icons | Done | thinner line icons (stroke 1.5, theme colour), new: paintbrush, layers, award, massage, leaf |
| Stylists | Done (main DB) | `npm run team:add-stylists -- --photos <dir> --passwords-out <file>` (idempotent): آرش فرزادفر (09000000001, senior, all 17 services), حامد محمدی (11 services incl. بوتاکس مو), اروین احمدی (8 services incl. بوتاکس مو) — بوتاکس مو for all stylists per the owner's later reply «نه همه». Team profiles published with the photos from the Word file (re-encoded by the upload pipeline) and short bios. Temporary passwords (change required at first login) written to a file outside the project for the owner |
| Weekly schedules | **Owner** | none given → the three stylists have no working hours yet, so no bookable slots until hours are set (stylist panel or /admin/schedules) |
| Senior stylist panel | Implemented + tested | see PROJECT_ARCHITECTURE §4; read-only; e2e: senior can, stylist/customer/admin 403, guest → login, admin toggle audited, own bookings separate |
| Fix found by the full e2e run | Fixed | unavailability date pickers were controlled inputs: a date typed before hydration was wiped on the next re-render (failed only on a slow full run) → uncontrolled, hint synced on mount |

Tests (owner's PC, 2026-11-05): `tsc --noEmit` clean, unit **309/309** (+2 senior), `npm run build` OK, e2e **252/252** (+3 `senior.spec.ts`, +5 senior pages × light/dark in the dashboard responsive spec, desktop + mobile).

## Owner's service list + optional price/duration + service icons — DONE (2026-11-02)
Migration `20261101204536_service_optional_price_icon` (`Service.priceRials` / `durationMin` nullable, new `Service.icon`).

| Area | Status | Notes |
|---|---|---|
| 15 services added to the main DB | Done | `npm run catalog:add-services` (idempotent, by slug/name; audit rows written). Price and duration empty, active, no category, no stylists yet. Owner's typo «گیریم داماد» saved as «گریم داماد» |
| Icons | Implemented + tested | allow-list extended (lucide): wand, eye, user, camera, beard, waves, sprout, bandage, syringe (+ existing). Picked per service in the admin form; shown on public service cards, the service page and home featured cards |
| Empty price/duration | Implemented + tested | admin may leave them empty; public shows «قیمت: تعیین نشده» / «مدت: تعیین نشده»; such services are not bookable (hidden from /book, no book button, `resolveItem` refuses them; packages containing one without an explicit duration are not bookable either) |
| To make them bookable | Owner | set price + duration and assign stylists in /admin/catalog/services |

Known (pre-existing): migrations `20261030174950_users_admin` and `20261031105438_portfolio_blog` contain lowercase table names (generated on Windows). They work on Windows/case-insensitive MariaDB but would fail on a Linux host with case-sensitive table names → must be fixed (new corrective approach, never editing applied history blindly) before deploying to Linux. The new migration was corrected to `Service`.

## Stylist unavailable times (owner-approved extra feature) — DONE (2026-11-01)
Migration `20261101185900_stylist_recurring_blocks`. Extends Phase 4B (time off + weekly breaks) instead of duplicating it.

| Area | Status | Notes |
|---|---|---|
| One-off ranges | Implemented + tested | existing `StylistTimeOff`: date + optional time from–to, or whole day(s) (max 90 days), private note |
| Recurring blocks | Implemented + tested | new `StylistRecurringBlock`: daily; weekly (chosen weekdays); monthly by Jalali day of month (31st skipped in 30-day months, 30 skipped in a 29-day Esfand); monthly "first/second/third/fourth/last <weekday>"; time range or whole day; optional start/end dates; private note; max 50 per stylist |
| Availability | Implemented + tested | slots exclude both kinds; the booking transaction re-checks under the stylist row lock (also reschedule requests/approvals) |
| Race safety | Implemented + tested | blocks are created under the same stylist lock as bookings; unit test runs booking vs block creation in parallel (6 rounds): never both |
| Conflicts with existing bookings | Implemented + tested | active bookings (pending, confirmed, reschedule requested, in progress, awaiting confirmation) overlapping the new block are listed; saving needs an explicit tick; nothing is cancelled; all other active admins get an in-app notification linking to the stylist's schedule; audit log records the conflict count |
| Who can edit | Implemented + tested | stylist: own blocks only (stylistId from the session, forged ids refused, delete of another stylist's block refused); admin: any stylist via /admin/schedules |
| UI | Implemented + tested | "زمان‌های عدم حضور" card in /stylist/schedule and /admin/schedules: list (Jalali dates, Persian rule description), one-off + recurring forms, Jalali date shown under each date picker; light/dark + mobile covered by the dashboard responsive spec |
| Edit in place | Not implemented | change = delete + add again |
| Notes privacy | Implemented + tested | notes only on the schedule pages (stylist + admin), never in customer pages |

Tests (owner's PC, 2026-11-01): `tsc --noEmit` clean, unit **305/305** (+12: recurrence incl. Jalali month boundaries/31st/Esfand, weekly, daily, start/end dates, overlap; conflicts; IDOR; booking-vs-block concurrency ×6), `npm run build` OK, e2e **238/238** (+4 `flows-unavailability.spec.ts`).

## Phase Nine — security review + release preparation — DONE (2026-11-01), NOT deployed
Owner approved Phase Nine without deployment, paused it, then resumed ("برو ادامه"). Nothing deployed, uploaded or pushed.
Full findings: `docs/SECURITY_REVIEW.md`. Deployment guide: `docs/DEPLOYMENT.md`.

| Item | Status | Notes |
|---|---|---|
| Authorization inventory | Implemented + tested | `tests/unit/authz-inventory.test.ts`: every server action / route handler reaches a server-side guard or is on an explained public allowlist. No gaps |
| Client IP / TRUST_PROXY (Medium) | Fixed + tested | rightmost-trusted-hop logic in `src/lib/request-ip.ts`; `TRUST_PROXY` now in `.env.example` |
| Open redirect (Medium) | Fixed + tested | whitespace/control chars/backslashes rejected anywhere |
| Dependencies (High, upstream) | Fixed | sharp 0.35.5, `npm audit` 0 vulnerabilities |
| Nonce CSP (Medium, defence in depth) | Implemented + tested | `src/proxy.ts`; e2e: fresh nonce per request, no CSP violations on public pages and dashboards (packaged build checked too) |
| HTTP 403 for wrong role | Implemented + tested | `forbidden()` + `app/forbidden.tsx`; all old e2e still pass |
| Cross-phase journeys | Tested (e2e, production build) | `tests/e2e/journeys.spec.ts`: register → book → stylist accept/arrival/after photo → customer completes → consent → admin publish → public portfolio → withdraw (unpublished, record kept, public URLs 404) → shop order paid via fake gateway → refund to wallet (reconcile OK) → ticket on the booking, stylist reply seen by customer → reports deltas (registrations, completed bookings, orders, gross, refunds) |
| Standalone package | Implemented + tested locally | `npm run package` → `dist/richstyle` (git-ignored, ~62 MB): allowlist (server, .next, node_modules, prisma schema+migrations, .env.example, deploy docs). Found + fixed: tracing copied `.env` and all sources into the standalone output, and only sharp's `.node` file without its libvips DLLs (pages returned 500). Started on port 3200 against the dev DB: health OK, public pages 200, dashboards 307 → login, login (argon2) works, no console/CSP errors; then stopped |
| Deployment docs | Written (not tried on a host) | cPanel/DirectAdmin + VPS, env var names, migrate deploy, uploads outside web root, backup cron, health check, HTTPS, PAYMENT_PROVIDER empty, TOTP key, rollback |
| Backup | Tested | `npm run backup` OK (57 tables) |
| Restore test (`backup:verify`) | Tested | no root GRANT needed (owner has no root password): the restore test now defaults to the test database `richstyle_test` (app user already owns it; emptied before and after; main DB still refused). Result: 58 tables, 43 rows, row counts match the manifest, ledger consistent. Unit 305/305 and the unavailability e2e spec pass afterwards |

Tests (owner's PC, 2026-11-01): `tsc --noEmit` clean, unit **293/293**, `npm run build` OK, e2e **229/229** full suite + new journeys spec **5/5** (with security-headers 4/4 re-run).

### Release-readiness checklist
| Item | State |
|---|---|
| Code: tests green, audit clean, security review done | ✅ |
| Standalone package builds and runs | ✅ (Windows build; Linux host needs Linux native binaries — see DEPLOYMENT.md §2) |
| Hosting type chosen (shared vs VPS), domain + HTTPS | ❌ owner |
| Production DB + env vars (`TOTP_ENCRYPTION_KEY`, `IP_HASH_SALT`, `TRUST_PROXY`, `UPLOAD_DIR`) | ❌ at deploy time |
| Successful `backup:verify` (local ✅); daily backup cron + off-server copy | ❌ owner (at deploy) |
| Finance rules (commission, refunds, wallet, withdrawals) | ❌ owner decisions (Phase Five) |
| Real payment gateway | ❌ not integrated — launch with online payment OFF |
| SMS/email provider (password reset, reminders) | ❌ not chosen — in-app notifications only |
| Legal texts + consent text legal review, real business info | ❌ owner |
| External penetration test | ⚠ recommended before real payments |

**Blockers for a public launch:** hosting decision, legal/business texts, restore test passing on the target host (passes locally). Gateway/SMS are not blockers if the salon launches with salon payments only.

## Phase Eight — reports, backups, SEO, performance — DONE (2026-10-31)
Migration `20261031121037_report_indexes` (indexes only). No finance rule was changed. Hosting still undecided → everything stays
portable (Node app on shared cPanel/DirectAdmin or VPS; no Redis, no queues, no background workers).

| Area | Status | Notes |
|---|---|---|
| Reports `/admin/reports` | Implemented + tested | SUPER_ADMIN only; Tehran-day date range (default last 30 days, max 366); definitions printed on the page. Bookings by status / stylist / service (paginated), completed vs cancelled vs no-show; revenue = VERIFIED online payments (gross) − REFUND ledger transactions = net, manual salon payments shown separately (not in net); outstanding settlements (total + per stylist); wallet liability (customer + stylist wallets); shop orders by status, sold total, top 10 products (sold orders only); tickets by status + age of open tickets; registrations per day (per week > 92 days). Grouped queries only (no N+1). CSV export of all sections (formula-safe) |
| Report indexes | Implemented | Booking(startsAt), Order(createdAt), Payment(status, verifiedAt), Settlement(status), Ticket(createdAt), Ticket(status, createdAt). EXPLAIN checked (see below) |
| Backup `npm run backup` | Implemented + tested (run on this PC) | `mariadb-dump --single-transaction --skip-add-locks` + uploads (private + public) + manifest (row counts, migration, version) → `BACKUP_DIR/richstyle-YYYYMMDD-HHMMSS.tar.gz` (default `../richstyle-backups`, refused inside public/.next/uploads); written as .partial then renamed; retention `BACKUP_RETENTION_DAYS` (14), newest always kept; credentials only in a temporary option file |
| Restore `npm run backup:restore` | Implemented + tested | `-- <archive> --target <db> [--uploads-dir <dir>]`; main DB refused unless `--i-understand --confirm <main db>`; live UPLOAD_DIR needs `--i-understand`; row counts checked after restore |
| Restore test `npm run backup:verify` | Implemented + tested | restores the latest archive into `RESTORE_TEST_DB` (default since 2026-11-01: the test DB `richstyle_test`, emptied before/after; never the main DB), compares row counts with the manifest, runs ledger reconciliation. Verified on this PC 2026-11-01 (58 tables, 43 rows, ledger consistent) |
| Backup docs | Implemented | `docs/BACKUP.md`: contents, settings, frequency (daily + before updates, weekly off-server copy, monthly restore test), Windows Task Scheduler + cron instructions (nothing scheduled on the PC), secrets kept separately (`TOTP_ENCRYPTION_KEY`, `IP_HASH_SALT`, DB password), encryption for off-server copies, limitations |
| SEO | Implemented + tested | every public page: title/description, self-referencing canonical (paged lists keep `?page=N`; search results noindex), Open Graph + Twitter card with the page's own image (catalog, blog) or the default `/og.png` (brand only). Portfolio pages deliberately use the default image (social networks cache share images; consent can be withdrawn). HairSalon JSON-LD on the home page only once the admin entered a phone or address, with only filled fields (no rating/price/geo). Blog Article JSON-LD. Sitemap: published/active services, packages, products, pages, blog posts and portfolio entries only. robots.txt blocks private areas. One h1 per page, no skipped heading levels and alt on every image (checked by e2e on all public pages) |
| Public read cache | Implemented + tested | `src/lib/public-cache.ts`: catalog, blog, portfolio reads cached with tags; every action that changes them clears the tag (`updateTag`) — catalog/shop/finance/blog/portfolio/booking actions. Portfolio 60 s max, others 300 s (only for changes outside the app). Errors are never cached |
| Images | Implemented + tested | `ResponsiveImg`: both stored WebP sizes (400 px + 1600 px) in srcset/sizes, lazy + async decoding, priority for the main image; catalog gallery, team, carousel, blog post, before/after slider |
| Health + status | Implemented + tested | `GET /api/health` → 200 `{status, db, time}` / 503 (no versions/hosts/errors, no-store) for uptime monitors; admin `/admin/system`: DB ok + latency, DB size, last migration, last backup (warning after 36 h), upload files/size, free disk, app version, uptime |
| Dependencies | Checked | all dependencies in use; none added in Phase Eight |

First-load JavaScript (production build, measured in a fresh browser per route; gzip / raw):
`/` 140.9 / 465.9 KB · `/services` `/shop` `/portfolio` `/blog` `/team` 139.4 / 462.6 KB · `/contact` 141.4 KB · `/login` `/register` 141.0 KB ·
`/admin` `/admin/reports` `/admin/system` `/admin/bookings` 143.8 / 475.1 KB · `/admin/finance/ledger` 147.3 KB · `/admin/blog` 148.7 KB.
~117 KB gz of that is the shared React + Next.js runtime (two chunks); app code per page is ~20–30 KB gz. (Next 16 no longer prints these sizes in `next build`.)

EXPLAIN (test DB): all checked queries use indexes, no full scans — report bookings (Booking_status_startsAt), verified revenue (Payment_status_*), refunds (LedgerTransaction_type_createdAt → Wallet_type → LedgerEntry_walletId_createdAt), open tickets (Ticket_status_createdAt), registrations (User_createdAt), settlements (Settlement_status), public portfolio/blog/services lists, admin/stylist booking lists, /media lookup (index_merge path/thumbPath), unread notifications. Small test tables make the optimizer pick broader indexes; the new range indexes are there for real volumes.

Backup results on this PC (2026-10-31): main DB `richstyle` → archive OK (57 tables, 39 rows, 0 upload files). Test DB with e2e data → archive OK (57 tables, 463 rows, 16 private + 10 public files, 0.03 MB) → restored in 2.1 s, row counts match, ledger consistent (5 wallets, 7 transactions). Main-DB guard: restore into `richstyle` refused (exit 3).

Tests (owner's PC, 2026-10-31): unit **277/277** (257 old + 20 new: reports 7, backup 5, SEO 4, system 4), `tsc --noEmit` clean, `npm run build` OK,
e2e **225/225** (new `ops-seo.spec.ts`: reports + CSV + system admin-only, health, OG image, sitemap/robots contents, canonical/OG/heading/alt on all public pages, srcset; reports/system in the layout specs).

## Phase Seven — consent-aware portfolio + blog — DONE (2026-10-31)
Migration `20261031105438_portfolio_blog`. No finance rule was changed (one robustness fix, see below).

| Area | Status | Notes |
|---|---|---|
| Consent | Implemented + tested | `PortfolioConsent` per booking: scope INTERNAL_ONLY / CUSTOMER_VISIBLE / PUBLIC_PORTFOLIO, face-visible flag, consent text version, hashed IP, granted/withdrawn time. Only the booking's own customer can set it (IDOR-checked). Opt-in: nothing selected by default (booking form checkbox unchecked). Withdraw any time. Every grant/withdrawal audited |
| Consent text | Implemented + tested | admin-editable in `/admin/portfolio/settings`; each change = new version; consents store the version they agreed to. Default text is a SAMPLE — needs legal review |
| Auto drafts | Implemented + tested | booking → COMPLETED with ≥1 BEFORE and ≥1 AFTER photo creates one DRAFT entry (unique per booking, idempotent, failure never blocks completion) |
| Publish | Implemented + tested | needs active PUBLIC_PORTFOLIO consent AND admin action (auto-publish setting, default OFF). Public copies are re-encoded (new names, no metadata) only at publish; consent re-checked under a booking row lock |
| Withdrawal | Implemented + tested | owner rule (2026-10-30): **unpublish, never delete**. Withdrawal or lowered scope → entry unpublished immediately (WITHDRAWN / UNPUBLISHED), public copies switched to private in the same transaction (URL → 404 at once) and moved out of the public folder; entry, originals and copies are kept. A new PUBLIC consent brings a WITHDRAWN entry back to UNPUBLISHED; the admin can then republish (same copies). Portfolio images are cached 60 s, private only. Admin unpublish works the same way; only the admin's explicit delete removes files |
| Manual entries | Implemented + tested | admin upload of before/after with a required consent checkbox + written declaration (stored, audited) |
| Admin portfolio | Implemented + tested | `/admin/portfolio` list/filter by status, why-not-publishable reason, edit, publish/unpublish, delete; private originals shown to admins only |
| Public portfolio | Implemented + tested | `/portfolio` grid (category filter, pagination), `/portfolio/[id]` keyboard-accessible before/after slider. Explicit field whitelist: no customer name, phone, booking id or notes |
| Home carousel | Implemented + tested | prev/next, swipe, pause on hover/focus, no autoplay with reduced motion; home "latest posts" section |
| Blog | Implemented + tested | categories, tags, posts (safe Markdown renderer, HTML shown as text), admin CRUD + publish/unpublish, `/blog` (pagination, category/tag filter, search), `/blog/[slug]` with OG + JSON-LD Article; sitemap lists published posts only |
| Finance robustness | Implemented + tested | found by repeated test runs: parallel first-time wallet creation could hit a MariaDB deadlock (P2034) and fail a duplicate request. Finance transactions now retry on P2034 only (`financeTransaction`); idempotency keys are re-checked inside, rules unchanged |

Tests (owner's PC, 2026-10-31): unit **256/256** (245 old + 11 portfolio/blog; suite run 4× green after the retry fix), `tsc --noEmit` clean, `npm run build` OK,
e2e **215/215** (new `flows-portfolio.spec.ts`: no-consent draft not publishable, consent → publish → public without customer data, private photo URL 404, withdrawal → removed + image 404, manual entry declaration, carousel controls + reduced motion, blog draft/publish/unpublish + XSS + JSON-LD + sitemap, role gating; portfolio/blog pages added to the layout/theme/mobile specs).

On the existing install, add the PORTFOLIO and LATEST_POSTS home sections in `/admin/home` (seed adds them only on fresh installs).

## Phase Six — support tickets + notifications — DONE (2026-10-31)
Migration `20261031102925_support`. No finance rule was changed.

| Area | Status | Notes |
|---|---|---|
| Ticket model | Implemented + tested | TicketCategory (admin-managed), Ticket (subject, description, category, priority LOW/NORMAL/HIGH/URGENT, status OPEN/AWAITING_CUSTOMER/AWAITING_STAFF/RESOLVED/CLOSED/ARCHIVED, related booking/order/product, assignee), TicketMessage (plain text, rendered escaped; internal flag), TicketAttachment (private image, existing upload validation, max 10 per ticket), TicketEvent history |
| Permissions | Implemented + tested | one pure matrix (`src/lib/support/access.ts`): customer = own tickets; stylist = tickets of bookings CURRENTLY assigned to them (re-read on every request; reassignment moves access); admin = all. No access = 404 |
| Routing | Implemented + tested | booking ticket → that booking's stylist (+ admins see all); order/product/general → admin queue (all admins notified) |
| Customer | Implemented + tested | create only on OWN bookings/orders (server-checked; forged ids rejected), reply, close, reopen within 30 days of closing |
| Stylist | Implemented + tested | view/reply, internal notes, mark resolved |
| Admin | Implemented + tested | list with search + filters (status, priority, category, assignee, queue, date), reply, internal notes, assign to an admin, priority/category, any status, archive (from resolved/closed; archived = read-only, never deleted), categories page; sensitive actions audited |
| Internal notes | Implemented + tested | hidden from customers (messages, attachments, notifications) |
| Rate limits | Implemented | ticket creation 5/hour, replies 30/hour per user |
| Notifications | Implemented + tested | written in the same DB transaction as the event: booking request (stylist), booking status (other party), reschedule request (stylist), order status (customer), payment verified (customer), refund (customer), settlement created/paid (stylist), new ticket, replies (participants; internal → staff only), ticket status (customer). Links are relative paths only; texts contain no phone numbers, notes or photos |
| Bell + page | Implemented + tested | header bell with unread count (server-rendered, refreshed on navigation and every 60 s, no websockets); `/notifications` with mark read / mark all read, pagination |
| SMS / email | Not implemented (by design) | `NotificationChannel` interface with disabled `sms` and `email` adapters; nothing is sent until a provider is chosen |

Tests (owner's PC, 2026-10-31): unit **245/245** (234 old + 11 support/notifications), `tsc --noEmit` clean, `npm run build` OK,
e2e **197/197** (new `flows-support.spec.ts` + ticket/notification pages in the layout spec).

## Phase Five — payments, wallets, ledger — DONE (2026-10-31), finance rules still pending
Migration `20261031093023_finance`. **No real payment gateway is integrated** and **no business rule was invented**:
everything the owner has not decided is configurable and OFF by default.

**Unanswered owner decisions (blocking real use):**
1. Payment gateway provider (Zarinpal / IDPay / bank IPG) and merchant credentials → then implement the adapter (see `src/lib/payments/providers/README.md`).
2. Commission split: salon share % (global and/or per stylist) → until set, no automatic stylist settlements.
3. Refund policy (who gets what, when; wallet vs. bank refund; text for customers) and late-cancel / no-show penalties (none charged now).
4. Stylist withdrawals (allowed? minimum? schedule?) → setting exists, feature not built.
5. What customers may do with wallet balance (pay bookings/orders with it?) → not built.
6. Refund of a booking whose stylist share was already settled (currently blocked; needs a rule).

| Area | Status | Notes |
|---|---|---|
| Double-entry ledger | Implemented + tested | `LedgerTransaction` (unique idempotencyKey) + ≥ 2 `LedgerEntry` summing to 0; append-only (no update/delete code paths, code-scan test); corrections = reversal transactions |
| Wallets | Implemented + tested | CUSTOMER / STYLIST (per user), SALON_REVENUE, GATEWAY/CASH/PAYOUT/REFUND clearing, ADJUSTMENTS; cachedBalance updated in the same transaction; user + salon wallets can never go negative |
| Concurrency | Implemented + tested | READ COMMITTED + wallet rows locked `FOR UPDATE` in id order; 15 parallel debits on a 1000 balance → exactly 10; 20 cross transfers A↔B without deadlock; same key 5× in parallel → 1 transaction |
| Reconciliation | Implemented + tested | `npm run finance:reconcile` (exit 2 on problems) + admin overview; detects tampered cached balances and unbalanced transactions |
| Payment gateway interface | Implemented + tested | provider-agnostic; only a FAKE adapter (dev or `*_test` DB only, never real production); `PAYMENT_PROVIDER` empty → online payment off with clear notices |
| Online payment flow | Implemented + tested (fake) | order/booking → payment (amount from DB) → provider → callback → **server-side verify** (amount must match) → one PAYMENT ledger txn + PAID, on the locked payment row; repeated/parallel callbacks do nothing; forged "OK", not-paid and amount mismatch → FAILED + audit |
| Manual payments | Implemented + tested | admin only, reason required, MANUAL_PAYMENT ledger txn (cash clearing → salon) for orders and bookings |
| Settlements | Implemented + tested (rules off) | when a booking is COMPLETED + PAID and a commission % is set: one settlement (key `booking:<id>:settle`, unique bookingId), integer split (commission rounded down), stylist wallet credited; admin records payouts once |
| Refunds | Implemented + tested | admin only; order: PAID/PROCESSING → REFUND_PENDING (reason) → refund form; booking: start + complete; one REFUND txn (`refund:<kind>:<id>`) to customer wallet or external refund clearing; never twice |
| Adjustments + reversals | Implemented + tested | SUPER_ADMIN, reason required, idempotent per form submit, audited |
| Dashboards | Implemented + tested | customer `/account/wallet` (balance, entries, online payments); stylist `/stylist/wallet` (own settlements only); admin `/admin/finance` (+ ledger with filters + CSV export, payments, settlements, refunds, adjustments, settings) |
| CSV export | Implemented + tested | admin only (others 404), formula injection neutralised, UTF-8 BOM, amounts in Rials |

Tests (owner's PC, 2026-10-31): unit **234/234** (207 old + 10 ledger + 17 payments/settlements/refunds/adjustments), `tsc --noEmit` clean, `npm run build` OK,
e2e **178/178** (new `flows-payments.spec.ts` + finance pages in the layout spec). Reconcile on the dev DB: OK (no finance data yet).
Bugs found by the new tests and fixed: payment labels were imported from a client module into a server component (rendered empty); payment callback redirected to the configured site URL instead of the request origin.

## Phase Four — catalog, booking, shop orders — DONE (2026-10-30)
Migrations: `20261030182514_catalog`, `20261030184019_booking`, `20261030190500_shop_orders` (applied to dev + test DB).
No payment gateway (Phase Five): payment status is only recorded by an admin; no wallet credits; no fees or penalties are charged automatically.

| Area | Status | Notes |
|---|---|---|
| Service categories (icon allow-list), services, packages, stylist ↔ service | Implemented + tested | admin CRUD, reorder, images (public uploads), audit `catalog.*`; price integer Rials ≥ 0, duration 5–600 min; package duration explicit or sum; services/packages/products in use are never hard-deleted (deactivate instead) |
| Product categories, products | Implemented + tested | stock empty = unlimited; not tied to a stylist |
| Public `/services`, `/services/[slug]`, `/packages`, `/packages/[slug]`, `/shop`, `/shop/[slug]` | Implemented + tested | only active items in active categories; empty states; home "services" section shows real categories (icons) + featured services; sitemap entries |
| Booking settings `/admin/booking-settings` | Implemented + tested | defaults below; price display Rial/Toman (storage always Rials) |
| Stylist schedules | Implemented + tested | weekly hours (2 ranges/day) + breaks + time off; stylist edits own (`/stylist/schedule`), admin any (`/admin/schedules`) |
| Availability | Implemented + tested | duration fits inside hours, no break/time off/other booking overlap, lead time, horizon, step grid; Tehran fixed UTC+03:30, stored UTC |
| Booking + double-booking prevention | Implemented + tested | transaction at READ COMMITTED; first statement locks the stylist's User row (`FOR UPDATE`), then re-checks the slot and inserts; 10 parallel requests → exactly 1 booking |
| Booking state machine | Implemented + tested | one transition table (`src/lib/booking/state-machine.ts`), roles + conditions; changes run on the locked booking row; repeats are no-ops; history rows + audit |
| Booking photos | Implemented + tested | private uploads in `UPLOAD_DIR/private`, served only by `/bookings/photos/[id]` to the customer, the assigned stylist and admins (others: 404); AFTER photo required before final confirmation |
| Booking UI | Implemented + tested | `/book` (service/package → stylist → day → slot → note + optional photo); customer list/detail/cancel/reschedule request/confirm; stylist list/detail (accept, reject with reason, arrived, after photo, submit, no-show, reschedule answer); admin all bookings with filters, any valid transition with reason, payment status (record only) |
| Cart + checkout | Implemented + tested | server-side cart per customer; checkout locks the cart rows, snapshots prices, decrements stock with `stock >= qty` (no oversell: 6 parallel buyers of the last item → 1 order); duplicate submit → one order |
| Order state machine + admin management | Implemented + tested | PENDING_PAYMENT → PAID (admin, manual) → PROCESSING → SHIPPED / READY_FOR_PICKUP → DELIVERED; CANCELLED (customer while unpaid, admin); REFUND_PENDING → REFUNDED; stock returned once when goods were never handed over |
| Customer orders | Implemented + tested | `/cart`, `/account/orders`, `/account/orders/[id]` (tracking timeline, cancel while unpaid) |

Booking defaults (owner to confirm, editable in `/admin/booking-settings`):
- stylist approval required: yes · customer final confirmation required: yes · auto-complete after N hours without customer answer: off
- slot step 15 min · booking horizon 30 days · minimum lead time 2 h (120 min)
- customer may cancel / request reschedule until 24 h before the start; later = contact the salon (no automatic fee)
- no-show only by the assigned stylist or an admin, after the start time; "arrived" from 60 min before the start
- timezone Asia/Tehran (stored UTC) · prices integer Rials, display Rial (Toman option)
- shop: shipping fee not calculated (0) · orders start as "awaiting payment"

Tests (owner's PC, 2026-10-30): unit **207/207** (138 old + 34 catalog + 23 booking + 12 shop), `tsc --noEmit` clean, `npm run build` OK,
e2e **162/162** (desktop + mobile; new: `catalog.spec.ts`, `flows-booking.spec.ts`, `flows-shop.spec.ts`, more pages in the layout specs).
Seed: no services, prices or products (owner enters real ones); booking settings row with the defaults; "خدمات" and "فروشگاه" links added to an untouched header.

## Phase Three — users, roles, dashboards — DONE (2026-10-30)
| Area | Status | Notes |
|---|---|---|
| Migration `20261030174950_users_admin` | Implemented + tested | User: lastLoginAt, mustChangePassword, totpSecretEnc, totpEnabledAt, totpLastStep; tables RecoveryCode, LoginChallenge; applied to dev + test DB (existing accounts unchanged) |
| /admin/users | Implemented + tested | search (name / phone, Persian digits ok), filters (role, status, deleted), 20 per page; detail page with recent events |
| Create user (any role) | Implemented + tested | temp password (14 chars) shown once, stored only as argon2id hash; mustChangePassword set |
| Edit / role / status / soft delete / password reset | Implemented + tested | role change and deactivation end the user's sessions; delete is soft only; reset = new temp password shown once + logout everywhere |
| Self-protection + last super admin | Implemented + tested | admin cannot change own role/status/deletion/reset here; in a DB transaction all active SUPER_ADMIN rows are locked (FOR UPDATE, id order) and the actor must still be one of them, so at least one active SUPER_ADMIN always remains (tested with simultaneous mutual demote/deactivate/delete) |
| /admin/audit | Implemented + tested | filters: action (exact or prefix), actor (name/phone), date range (Tehran days), 50 per page |
| Profile (all roles) | Implemented + tested | /account/profile, /stylist/profile, /admin/profile: name + email; phone change disabled until SMS verification exists |
| Change password (all roles) | Implemented + tested | current password required, 5 tries / 15 min, other sessions logged out; forced via /change-password when mustChangePassword (pages redirect, role-protected actions refused) |
| Admin 2FA (TOTP) | Implemented + tested | otpauth (RFC 6238, SHA-1/6 digits/30 s, ±1 step), QR via qrcode + manual key; secret AES-256-GCM encrypted with TOTP_ENCRYPTION_KEY; each time step accepted once (replay protection); 10 single-use recovery codes (SHA-256 hashed, shown once); disable needs password + code |
| 2FA login | Implemented + tested | after the password, a 5-minute pending challenge (DB, hashed id in httpOnly cookie `rs_2fa`); max 5 wrong codes per challenge, 10 per user and 20 per IP per 15 min; no session until the code is right |
| 2FA policy | Decision (default) | optional; the admin area shows a banner until it is enabled. Owner decision: make it mandatory for admins? |
| Dashboards | Implemented + tested | sidebar for admin / customer / stylist; customer + stylist overview show empty states naming the phase (booking = Phase Four; shop, wallet, tickets = later phases); stylist sees linked team profile read-only |
| Admin metrics | Implemented + tested | total (not deleted), per role, active (ACTIVE + not deleted), "logged in within last 30 days" (lastLoginAt), new accounts 7 / 30 days; definitions written on the page |
| Audit log | Implemented + tested | user.created/updated/role_changed/status_changed/deleted/password_reset/profile_updated, auth.password_changed, auth.2fa_enabled/disabled/failed, auth.recovery_code_used |

Tests (owner's PC, 2026-10-30): unit **138/138** (114 old + 24 users/2FA), `tsc --noEmit` clean, `npm run build` OK,
e2e **106/106** (69 old + 13 `users.spec.ts` + 24 `dashboard-responsive.spec.ts` = 12 desktop + 12 mobile).
New dependencies: `otpauth` 9.5.2, `qrcode` 1.5 (+ `@types/qrcode` dev).
`TOTP_ENCRYPTION_KEY` was generated into the owner's `.env` (random 32 bytes, not printed). The owner's real admin account was not changed (no 2FA enabled, password untouched).

## Phase 2B — public pages + content management — DONE (2026-10-30)
| Area | Status | Notes |
|---|---|---|
| Migration `20261030172310_cms_pages` | Implemented + tested | Page, HomeSection, TeamMember, TrustBadge, Upload, ContactMessage (+ enums PageKind, HomeSectionType, UploadVisibility); applied to dev + test DB |
| Safe page text | Implemented + tested | limited Markdown (## / ### / lists / **bold** / [link](/path or https)); React renders text only, HTML/script shown as text; unsafe link targets dropped |
| Image upload | Implemented + tested | admin only; magic bytes (JPEG/PNG/WebP only; SVG/HTML rejected), max 5 MB, max 4000 px, re-encoded to WebP with metadata stripped (1600 px + 400 px thumb), random names in `UPLOAD_DIR/public` (git-ignored), served by `/media/[file]` (name whitelist, DB lookup, PUBLIC only, nosniff) |
| /admin/pages, /admin/pages/[id] | Implemented + tested | create LEGAL/CUSTOM, edit, publish, SEO fields, delete (about/contact cannot be deleted or renamed); reserved slugs blocked |
| /admin/home | Implemented + tested | sections CRUD, reorder, active toggle; CTA href validated like menus |
| /admin/team | Implemented + tested | CRUD, photo + alt, reorder, publish, optional link to a STYLIST account (must be a stylist, one member per account) |
| /admin/badges | Implemented + tested | CRUD, image + alt (required), https link, publish, reorder; **no badges seeded** |
| /admin/messages | Implemented + tested | list (new first), mark handled / new (audited) |
| Public `/`, `/about`, `/team`, `/contact`, `/p/[slug]` | Implemented + tested | home renders active sections in order (fallback hero if none); drafts are 404; team shows public fields only (no phone/email/account) |
| Contact form | Implemented + tested | Zod validation, honeypot, 5 per hour per IP, stores ContactMessage only (no email/SMS); IP stored only as salted hash when `IP_HASH_SALT` is set |
| Footer | Implemented + tested | published LEGAL page links + published trust badges only |
| SEO | Implemented + tested | per-page title/description/canonical/Open Graph with settings defaults; `/sitemap.xml` (published pages only, built per request); `/robots.txt` disallows /admin, /account, /stylist, /dashboard, /login, /register; one h1 per page; alt text required |
| Audit log | Implemented + tested (unit) | cms.page_*, cms.home_section_*, cms.team_*, cms.badge_*, upload.created/deleted, contact.message_received/handled |
| Seed | Implemented + run on dev DB | idempotent: about + contact (published, placeholder text); legal drafts (unpublished, marked "متن نمونه – باید توسط مدیر و مشاور حقوقی بازبینی شود"): terms, privacy, cancellation-refund, booking-rules, wallet-payment; 5 placeholder home sections; adds team/about/contact to an untouched header. No team members, badges, testimonials, phone numbers or addresses seeded |

Tests (owner's PC, 2026-10-30): unit **114/114** (70 old + 9 uploads + 35 content), `tsc --noEmit` clean, `npm run build` OK,
e2e **69/69** (41 old + 12 `content.spec.ts` + 16 `public-responsive.spec.ts` = 8 desktop + 8 mobile).
New dependency: `sharp` 0.34.5 (image decoding/re-encoding).

## Phase One — what exists
| Area | Status | Notes |
|---|---|---|
| App skeleton (Next.js App Router, TS strict) | Implemented + tested | `npm run build` passes, `tsc` clean |
| DB schema + first migration | Implemented + tested | User, Session, PasswordResetToken, AuditLog, RateLimit |
| Register / login / logout | Implemented + tested | server actions, Zod validation, Persian digits accepted |
| Password hashing | Implemented + tested | argon2id (`@node-rs/argon2`), timing-safe unknown-user path |
| Sessions | Implemented + tested | random 256-bit token, only SHA-256 stored, httpOnly + SameSite=Lax (+Secure in prod), 30-day sliding |
| Roles + guards | Implemented + tested | SUPER_ADMIN → /admin, STYLIST → /stylist, CUSTOMER → /account; others see "no access" |
| Header auth state | Implemented + tested | guest: ورود/ثبت‌نام; logged in: name, role, dashboard link, logout |
| Light/dark theme | Implemented + tested | follows OS, toggle (system/light/dark) persists, no flash (inline head script) |
| Design tokens + shared UI | Implemented | Button, ButtonLink, Card, Field, Alert; tokens in globals.css |
| Header/footer layout, RTL, Vazirmatn | Implemented + tested (mobile overflow) | footer content becomes admin-editable in Phase Two |
| Error handling + logging | Implemented, partly tested | custom 404 (tested), error/global-error pages, JSON logger with secret redaction (tested), onRequestError hook |
| Security headers | Implemented + tested | CSP, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, HSTS in prod, no X-Powered-By |
| Rate limiting | Implemented + tested | DB-backed: login 20/15min per IP + 5/15min per phone; register 5/h per IP |
| Audit log | Implemented | register, login, failed login, seed admin creation |
| Super admin seed | Implemented + tested (cloud) | `npm run db:seed`, values from .env, refuses weak/default password |
| Password reset | Partial | self-service reset blocked (needs an SMS or email provider); admin reset with a one-time temp password works (Phase Three) |
| Admin 2FA | Implemented + tested (Phase Three) | optional TOTP + recovery codes |
| Open-redirect protection | Implemented + tested | `next` param only same-site paths |

## Files (main)
`prisma/schema.prisma`, `prisma/migrations/…_init`, `prisma/seed.ts`, `prisma.config.ts`, `next.config.ts`,
`src/lib/{db,logger,validation,rate-limit,audit,cn}.ts`, `src/lib/auth/{password,session,current-user,guard,roles,actions}.ts`,
`src/components/{ui,layout}/*`, `src/app/{layout,page,not-found,error,global-error}.tsx`, `src/app/(auth)/*`,
`src/app/{account,stylist,admin,dashboard}/page.tsx`, `src/instrumentation.ts`, `tests/**`, `README.md`, `.env.example`, `.gitignore`.

## Database
Migration `20261028203303_init`. MariaDB, utf8mb4. Test DB must be named `*_test` (tests refuse otherwise).

## Tests (actual results, cloud Linux container, MariaDB 10.11, Node 22 — 2026-10-28)
- Unit (Vitest, test DB): **31 passed / 31** — phone normalization, schemas (no mass assignment), open redirect, log redaction, argon2, session create/validate/expire/renew/inactive/deleted/logout, roles, rate limit incl. concurrency.
- E2E (Playwright, production build on test DB): **21 passed / 21** — guest header, register→dashboard→header→logout, role isolation (customer/stylist blocked from admin etc.), guest redirect, duplicate phone, wrong password, open redirect blocked, cookie flags, security headers, 404, theme (OS light/dark, no flash, persistence, system restore, colours), mobile no horizontal scroll.
- `npm audit --omit=dev`: 0 vulnerabilities. `tsc --noEmit`: clean.
- **Owner's Windows PC (2026-10-28):** MariaDB 11.4.13 (service `MySQL`, port 3306), Node 24.21.0. Unit **31/31**, build OK, E2E **21/21**. Commit `fe207c1`. Shadow-DB grant done; `prisma migrate dev` works.

## Known issues / limitations
- CSP: scripts use a per-request nonce (Phase Nine); styles still allow `'unsafe-inline'` (React style attributes).
- Forbidden pages return HTTP 403 via `forbidden()` (Next `experimental.authInterrupts`).
- Legal pages are drafts with placeholder text; the owner and a legal adviser must write/review them before publishing. The site makes no legal-compliance claim.
- Server-action body limit raised to 6 MB for image uploads (applies to all actions; auth and contact stay rate-limited).
- Uploaded files live on local disk (`UPLOAD_DIR`); back them up together with the database. Replaced/deleted images are removed.
- Contact messages are not forwarded by email/SMS (no provider yet); the admin reads them in /admin/messages.
- `TOTP_ENCRYPTION_KEY` must be backed up with the database and kept secret; if it is lost or changed, admins with 2FA must use a recovery code or have 2FA cleared in the DB.
- Phone numbers can be changed only by an admin (no SMS verification yet).
- E2E specs clear the login rate-limit table on the test DB between specs (the whole suite logs in from one IP).
- The 2FA "enabled" state in the admin sidebar banner refreshes on a full page load.
- Auto-complete of bookings (setting) needs a scheduled job calling `autoCompleteStale()`; no scheduler exists yet, so it is off by default.
- A reschedule request does not hold the requested time; it is re-checked when the stylist/admin approves it.
- No notifications yet (SMS/email): stylists and customers see changes when they open their dashboard.
- Payments: no real gateway; `PAYMENT_PROVIDER` must stay empty in production until a real adapter exists. Server-action redirects to an external provider must be checked against the CSP `form-action` rule when the real provider is added.
- Ledger amounts recorded before Phase Five (orders/bookings marked paid earlier) have no ledger entry; refunds of those post nothing (status only).
- Notifications are in-app only (no SMS/email provider). The bell refreshes on navigation and every 60 s.
- Admins can assign tickets only to admins; a booking's stylist always has access through the booking.
- Admin date filters use Gregorian date inputs (shown results in Jalali).
- Team members are public profiles, only optionally linked to stylist accounts (deeper stylist profiles come later).
- `next start` warns that it does not match `output: standalone` (e2e uses it on purpose; production will use `node .next/standalone/server.js`).
- Behind a reverse proxy, client IP comes from the `X-Forwarded-For` entry of the outermost trusted proxy (`TRUST_PROXY` hops).

## External services
Payment, SMS, AI: not started, no credentials.

## Git
Project folder `C:\Users\Admin\Documents\richsty.ir`. Local git on branch `main` (Phase One commit `fe207c1`). No remote. `AGENTS.md` is generated by `next dev` and intentionally left uncommitted.

## Next recommended action
1. Owner: still open from Phase Five — gateway + credentials, commission split, refund/penalty policy, stylist withdrawals, wallet use, refunds after settlement.
2. Owner: create ticket categories in `/admin/tickets/categories`; decide on an SMS/email provider for notifications.
3. Owner: have the portfolio consent text reviewed by a legal adviser (`/admin/portfolio/settings`); create blog categories/tags; add PORTFOLIO + LATEST_POSTS home sections in `/admin/home`.
4. Owner: `npm run backup:verify` works locally without root (uses the test DB); schedule `npm run backup` daily (docs/BACKUP.md); keep `.env` secrets in a password manager.
5. Phase Nine done (no deploy). Deployment only after the owner chooses the host and approves (docs/DEPLOYMENT.md).

## Decisions still open
- Hosting type (shared cPanel/DirectAdmin vs VPS) — needed before Phase Nine (deployment); Phase Eight kept everything portable.
- SMS provider (for password reset, OTP, reminders, phone-number change, notifications) — needed for self-service password reset and SMS notifications.
- Email provider for notifications (optional).
- Make admin 2FA mandatory? (currently optional with a banner).
- Booking defaults (see Phase Four list); late-cancel / no-show fees (none charged now); shipping fee and delivery area for shop orders.
- Payment gateway choice + credentials, commission split, refund/penalty policy, stylist withdrawals, wallet usage (see Phase Five).
- Real business texts, legal texts and trust badges (owner); legal review of the portfolio consent text.
- Later: payment gateway, commission rates, cancellation/no-show/refund rules, wallet rules, legal texts, real trust badges.
