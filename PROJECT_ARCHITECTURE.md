# PROJECT_ARCHITECTURE — Rich Style

Status: stack approved; Phase One (foundation) implemented. Sections 3–9 beyond users/sessions/audit are still plans.

## 1. Stack and why
Recommended **Option A**: Next.js 16 (App Router, server components + server actions, TypeScript),
Prisma 7 + MariaDB, Tailwind 4, Better Auth/Auth.js sessions with role checks in a server-side
`authorize()` layer, Zod, sharp for images, Vitest + Playwright. Admin panel built in-app
(shared table/form components). Reason: matches the owner's existing toolchain and hosting packaging.
Option B (alternative) is below; the data model, state machine, ledger and authorization model
in sections 2–9 apply to both.

### Implemented in Phase One
- Auth: own session layer (no auth framework). Token = 32 random bytes (base64url) in cookie `rs_session`;
  DB stores SHA-256(token). Sliding 30-day expiry. Inactive/soft-deleted users lose sessions.
  Passwords: argon2id via `@node-rs/argon2`. Login/register are server actions (Next checks Origin → CSRF protection).
- Guards: `requireUser`, `requireRolePage` (pages), `assertRole` (actions/route handlers). Every page checks on the server.
- Rate limits: `RateLimit` table, atomic `INSERT … ON DUPLICATE KEY UPDATE` fixed window.
- Logging: JSON lines to stdout/stderr, keys like password/token/secret redacted; `onRequestError` hook.
- Theme: inline head script sets `data-theme` before paint; Tailwind `dark:` variant bound to `[data-theme=dark]`.

### Implemented in Phase 2A (CMS settings + menus)
- Models (migration `20261029211914_cms_settings_menus`):
  - `SiteSetting` — singleton row `id = "site"`: businessName, tagline, phone, email, address, footerText,
    seoTitle, seoDescription, `workingHours` JSON (`[]` or 7 days `{day, closed, open, close}`), `socialLinks` JSON (`[{label, url}]`, https only, max 6).
  - `MenuItem` — location (enum `MenuLocation`: HEADER | FOOTER), label, href, sortOrder, isActive, openInNewTab.
- Layers: `src/lib/cms/schema.ts` (Zod; href = internal "/path" or https URL, no `//`, `javascript:`, `data:`, `http:`) →
  `service.ts` (writes, ordering, audit `cms.*`) ← `actions.ts` (server actions, `assertRole(SUPER_ADMIN)` first, then `updateTag`).
- Reads: `queries.ts` — public `getSiteSettings()` / `getMenu(location)` via `unstable_cache` tags `cms:settings` / `cms:menus`
  (300 s safety revalidate; DB errors fall back to placeholder settings / empty menus); admin pages use uncached loaders.
- Consumers: header (HEADER menu, desktop + mobile), footer (settings + FOOTER menu), root metadata, home hero.
- Seed: idempotent — settings row created if missing (placeholder texts only, never overwrites edits); a menu's defaults
  (HEADER "خانه", FOOTER خانه/ورود/ثبت‌نام) are added only when that location has no items.

### Implemented in Phase 2B (public pages + content)
- Models (migration `20261030172310_cms_pages`): `Page` (slug unique, kind ABOUT|CONTACT|LEGAL|CUSTOM, body = limited Markdown,
  isPublished, SEO fields), `HomeSection` (type, title/subtitle/body, CTA, isActive, sortOrder), `TeamMember` (public profile,
  specialties JSON, optional photo, optional unique link to a STYLIST user), `TrustBadge` (image required, https link),
  `Upload` (generated name + thumb, mime, size, dimensions, alt, visibility PUBLIC|PRIVATE), `ContactMessage` (name, phone,
  message, handled, salted ipHash).
- Layers: `src/lib/cms/content-schema.ts` (Zod + FormData readers) -> `content-service.ts` (rules, ordering, audit) <-
  `content-actions.ts` (`assertRole(SUPER_ADMIN)` first; public `submitContactAction` with honeypot + rate limit);
  reads in `content-queries.ts` (cached, tags `cms:pages|home|team|badges`, explicit public `select`s).
- Rendering: `src/lib/cms/markdown.ts` parses to plain data; `components/content/rich-text.tsx` renders React text nodes only.
- Uploads: `src/lib/uploads/validate.ts` (magic bytes, limits, name whitelist) + `service.ts` (sharp decode/re-encode, files in
  `UPLOAD_DIR/public`, delete when unused); `src/app/media/[file]/route.ts` serves PUBLIC files only.
- Routes: `/about`, `/contact` (system pages), `/p/[slug]` (LEGAL/CUSTOM), `/team`, `/sitemap.xml`, `/robots.txt`;
  `src/lib/seo.ts` builds per-page metadata (canonical + Open Graph).

### Implemented in Phase Three (users, roles, dashboards)
- Models (migration `20261030174950_users_admin`): User + `lastLoginAt`, `mustChangePassword`, `totpSecretEnc`, `totpEnabledAt`,
  `totpLastStep`; `RecoveryCode` (userId, SHA-256 codeHash, usedAt); `LoginChallenge` (SHA-256 id, userId, expiresAt, attempts, nextPath).
- Guards: `requireUser` redirects to `/change-password` while `mustChangePassword`; `assertRole` refuses then; `assertUser`
  for self-service actions (change-password allowed while pending).
- Users: `src/lib/users/{schema,service,queries,actions}.ts`. Role/status/delete run in a transaction that first locks all
  active SUPER_ADMIN rows (`FOR UPDATE`, id order) and then the target row; actor must still be an active admin, target
  must not be the actor, and an active SUPER_ADMIN must remain. Role change / deactivation / delete / reset end sessions.
- 2FA: `src/lib/auth/crypto.ts` (AES-256-GCM, "v1.iv.tag.data"), `totp.ts` (otpauth, ±1 step, replay via totpLastStep,
  recovery codes), `two-factor.ts` (enrollment, conditional updates so a code is used once, login challenge).
  Login: password OK + 2FA on -> challenge cookie `rs_2fa` (5 min) -> `/login/2fa` -> session.
- UI: `components/dashboard/{side-nav,dashboard-layout,empty-state}.tsx` shared by /admin, /account, /stylist;
  `components/account/*` (profile, change password, one-time secret display).
- Metrics: `getUserMetrics()` in `src/lib/users/queries.ts` (definitions in code comments and on the page).

### Implemented in Phase Four (catalog, booking, shop orders)
- Catalog models: `ServiceCategory` (icon name from `src/lib/catalog/icons.tsx`), `Service` (priceRials BigInt, durationMin,
  isActive/isBookable/isFeatured), `Package` (+ `PackageService`), `StylistService`, `ProductCategory`, `Product` (stock null =
  unlimited), `CatalogImage` (public Upload per service/package/product), `BookingSetting` singleton. Code: `src/lib/catalog/*`,
  money helpers `src/lib/money.ts` (parse/format, Rial/Toman display, never floats).
- Scheduling: `StylistWorkingHours`, `StylistBreak` (weekday 0 = Saturday, minutes after Tehran midnight), `StylistTimeOff` (UTC, one-off
  unavailability), `StylistRecurringBlock` (DAILY / WEEKLY bitmask / MONTHLY_DAY / MONTHLY_WEEKDAY, Tehran minutes, optional start/end
  dates, private note; monthly rules use the Jalali calendar). `src/lib/booking/time.ts` (fixed UTC+03:30), `availability.ts` (pure
  `computeSlots`), `recurrence.ts` (pure rule matching/expansion). Unavailability is created under the same stylist row lock as
  bookings; overlaps with active bookings need explicit confirmation and notify the admins (bookings are never auto-cancelled).
- Booking: `Booking` (price/name/duration snapshot, status, paymentStatus record-only, requestedStartsAt for reschedules,
  arrivedAt/By), `BookingStatusHistory`, `BookingPhoto` (PRIVATE Upload). Service: `src/lib/booking/service.ts`.
- **Lock strategy (bookings):** create = transaction at READ COMMITTED; first statement `SELECT … FROM User WHERE id = stylist
  FOR UPDATE`; then the slot is recomputed inside the transaction (hours, breaks, time off, recurring blocks, blocking bookings) and the row
  inserted. All writers for one stylist queue on that row, and READ COMMITTED makes the check see rows committed while waiting
  (REPEATABLE READ would keep an older snapshot). Status changes lock the booking row (`FOR UPDATE`); approving a reschedule
  also takes the stylist lock. Order: booking row → stylist row, never the reverse.
- **Booking state machine** (`state-machine.ts`, one table; ADMIN is allowed on every rule):
  PENDING_STYLIST_REVIEW → AWAITING_APPOINTMENT (stylist/admin) | REJECTED (stylist/admin, reason) | CANCELLED (customer within policy);
  AWAITING_APPOINTMENT → IN_PROGRESS (stylist, from 60 min before start; records time + actor) | CANCELLED / RESCHEDULE_REQUESTED
  (customer within policy) | NO_SHOW (stylist, after start); RESCHEDULE_REQUESTED → AWAITING_APPOINTMENT (stylist: approve = move
  to requested time if still free, or decline) | CANCELLED (customer within policy); IN_PROGRESS → AWAITING_FINAL_CONFIRMATION
  (stylist, ≥ 1 AFTER photo, when customer confirmation is on) | COMPLETED (when it is off; admin always); AWAITING_FINAL_CONFIRMATION
  → COMPLETED (customer). Same status again = no-op. Blocking statuses (hold the slot): all except REJECTED and CANCELLED.
- Private photos: `UPLOAD_DIR/private`, `/bookings/photos/[id]` checks the viewer (customer owner / assigned stylist / admin), else 404.
- Shop: `CartItem` (unique per user+product), `Order` (status, fulfillment PICKUP|DELIVERY, totals BigInt, stockRestored),
  `OrderItem` (name + unit price snapshot), `OrderStatusHistory`. Checkout locks the user's cart rows, then per line
  `UPDATE Product SET stock = stock - q WHERE id = ? AND stock >= q` (null stock skipped); any failure rolls everything back.
- **Order state machine** (`src/lib/shop/order-state.ts`): PENDING_PAYMENT → PAID (admin, manual) | CANCELLED (customer/admin, restock);
  PAID → PROCESSING | REFUND_PENDING (reason, restock); PROCESSING → SHIPPED (delivery) | READY_FOR_PICKUP (pickup) | REFUND_PENDING
  (reason, restock); SHIPPED / READY_FOR_PICKUP → DELIVERED; REFUND_PENDING → REFUNDED. Restock happens once (`stockRestored`).
- Test DB wipe runs in one transaction (FOREIGN_KEY_CHECKS is per connection).

### Implemented in Phase Five (payments, wallets, ledger)
- **Ledger model:** `Wallet` (key `TYPE` or `TYPE:userId`, type, allowNegative, cachedBalance BigInt), `LedgerTransaction`
  (type, unique idempotencyKey, description, refs to booking/order/payment, reversesId), `LedgerEntry` (walletId, signed BigInt).
  Every transaction has ≥ 2 entries summing to 0. Append-only: `src/lib/finance/ledger.ts` has no update/delete for
  transactions/entries (a unit test scans `src/` for such calls); mistakes are fixed with `REVERSAL` transactions.
- **Posting (`postInTx`)**: inside a READ COMMITTED transaction → ensure wallets exist → lock all involved wallet rows
  `FOR UPDATE` **sorted by wallet id** (fixed order = no deadlocks) → check the idempotency key (after the lock, so a
  parallel duplicate sees the first one) → reject negative balances unless allowed → insert transaction + entries →
  increment cachedBalance. Callers that also change an order/booking/payment lock **that row first, wallets last**.
- **Money flows:** online payment `GATEWAY_CLEARING → SALON_REVENUE`; manual payment `CASH_CLEARING → SALON_REVENUE`;
  settlement `SALON_REVENUE → STYLIST:<id>`; payout `STYLIST:<id> → PAYOUT_CLEARING`; refund `SALON_REVENUE →
  CUSTOMER:<id>` (wallet) or `→ REFUND_CLEARING` (external); adjustment `ADJUSTMENTS ↔ CUSTOMER/STYLIST:<id>`.
- **Payment flow:** `PaymentGateway` interface (`src/lib/payments/gateway.ts`, adapters in `providers/`). `startPayment`
  takes the amount from the DB, creates `Payment` (INITIATED → PENDING with provider authority) and redirects. The callback
  route (`/payments/callback`) never trusts the query: `handleCallback` calls `gateway.verify` server-side, then on the
  locked payment row (only if still PENDING) sets VERIFIED + posts the PAYMENT txn (`payment:<id>`) + marks the order PAID
  (or booking paymentStatus PAID). Not paid / amount mismatch → FAILED; customer cancel → CANCELLED; everything audited;
  raw callback query stored only as a SHA-256 hash.
- **Fake provider:** `providers/fake.ts` + `FakeGatewayPayment` table + `/payments/fake/[authority]` page +
  `/payments/fake-submit` route; available only when `NODE_ENV !== production` or the DB name ends with `_test`.
- **Settlements/refunds/adjustments:** `src/lib/finance/settlements.ts` (`FinanceSetting` singleton + `StylistCommission`
  overrides; all null/false by default). Reads in `queries.ts`; reconciliation in `reconcile.ts` (no `@/` imports, shared
  with `scripts/finance-reconcile.ts`).

### Implemented in Phase Six (support tickets + notifications)
- Models (migration `20261031102925_support`): `TicketCategory`, `Ticket`, `TicketMessage` (isInternal), `TicketAttachment`
  (PRIVATE Upload), `TicketEvent`, `Notification` (userId, type, title, body, relative link, readAt).
- Access: `src/lib/support/access.ts` — `ticketParty` (customer owner / CURRENT booking stylist / admin) + pure `can(party,
  action, ticket)` matrix. `service.ts` loads the ticket with its booking's stylistId on every call, so access follows
  booking reassignment; no access → "not found". Replies lock the ticket row; status follows (customer → AWAITING_STAFF,
  staff → AWAITING_CUSTOMER); internal notes never change status and are filtered out for customers (messages, attachments,
  notifications). Attachments are served by `/support/attachments/[id]` after the same check.
- Notifications: `src/lib/notifications/service.ts` `notify(tx, …)` is called with the event's transaction client
  (booking, order, payment, refund, settlement, ticket services), so a notification exists only if the event committed.
  Links pass `safeLink` (relative same-site path). `channels.ts` holds disabled SMS/email adapters. Header bell
  (`components/layout/notification-bell.tsx`) polls `/notifications/count` on navigation and every 60 s.

### Implemented in Phase Seven (consent-aware portfolio + blog)
- Models (migration `20261031105438_portfolio_blog`): `PortfolioConsent` (bookingId, customerId, scope, faceVisible,
  textVersion, ipHash, grantedAt, withdrawnAt), `ConsentText` (versioned), `PortfolioSetting` (autoPublish default off),
  `PortfolioEntry` (source AUTO|MANUAL, bookingId unique, private before/after upload ids, public copy ids,
  manualDeclaration, status DRAFT|PUBLISHED|UNPUBLISHED|WITHDRAWN), `BlogCategory`, `BlogTag`, `BlogPost`, `BlogPostTag`.
- `src/lib/portfolio/service.ts`: one active consent per booking (a new choice withdraws the old one). Draft on COMPLETED
  (`createDraftSafely`, called after settlement in the booking service). Publish: check blocker → `makePublicCopy`
  (sharp re-encode to a new PUBLIC upload) → READ COMMITTED transaction locks the Booking row, re-checks consent, sets
  PUBLISHED; on failure the new copies are deleted. Withdrawal/lower scope/admin unpublish never delete: in the same
  transaction the entry is taken down and its public copies' Upload rows become PRIVATE (so `/media` 404s at once);
  after commit `moveUploadFiles` moves the files to the private folder. Republish re-uses the kept copies (files moved
  back first, rows set PUBLIC inside the locked transaction). A new consent turns WITHDRAWN back into UNPUBLISHED.
  `/media` sends `private, max-age=60` for portfolio copies (revocable), long immutable cache for other images.
- Public reads (`queries.ts`) use an explicit `select` → `toPublic` whitelist (service name, category, date, public
  description, published team name, public image URLs). Private originals only via `/admin/portfolio/original/[id]`.
- Blog (`src/lib/blog/service.ts`): Zod schemas, slug rules shared with the catalog, existing safe Markdown renderer;
  public queries filter `status: PUBLISHED`; JSON-LD is serialized with `<` escaped.
- Finance: `financeTransaction(fn)` in `ledger.ts` wraps finance transactions (READ COMMITTED) and retries on Prisma
  P2034 (deadlock/write conflict) up to 4 attempts; external calls (gateway verify) stay outside the transaction.

### Implemented in Phase Eight (reports, backups, SEO, performance)
- Reports: `src/lib/reports/service.ts` — Tehran-day ranges (`resolveRange`: [from 00:00, to+1 00:00) Asia/Tehran → UTC),
  one aggregated query per number (groupBy/aggregate, one raw GROUP BY for registrations per day). Revenue = VERIFIED
  `Payment.amountRials` by `verifiedAt`; refunds = SALON_REVENUE side of REFUND ledger transactions; manual payments
  reported apart. `/admin/reports` + `/admin/reports/export` (CSV, SUPER_ADMIN, 404 otherwise). Indexes: migration
  `20261031121037_report_indexes`.
- Backups: `scripts/backup.ts`, `backup-restore.ts`, `backup-verify.ts` (tsx) with pure guards in `scripts/backup-lib.ts`
  (URL parsing, restore-target guard, BACKUP_DIR guard, naming, retention) and DB helpers in `scripts/backup-db.ts`.
  Uses `mariadb-dump`/`mariadb` + system `tar` (no new dependency); credentials via a temporary option file. See docs/BACKUP.md.
- SEO: `pageMetadata` (canonical, OG/Twitter, own image or `/og.png`, noindex option, `pagedPath`), `src/lib/seo-jsonld.ts`
  (`jsonLd` escaping, `localBusinessJsonLd` — HairSalon only from admin-entered phone/address and filled fields),
  `/og.png` route (next/og, Latin wordmark: the OG renderer cannot shape Persian), sitemap incl. published portfolio.
- Cache: `src/lib/public-cache.ts` wraps the public catalog/blog/portfolio loaders in `unstable_cache` with tags
  `pub:catalog`, `pub:blog`, `pub:portfolio`; actions' `refresh()` calls `updateTag`. Loaders throw (errors never cached);
  Dates are revived after the JSON cache. Services stay uncached (unit tests and admin pages read the DB directly).
- Images: `components/ui/responsive-img.tsx` — srcset of the stored 400 px + 1600 px WebP variants, sizes, lazy/async.
- Monitoring: `src/lib/system/status.ts` (`healthCheck`, `lastBackup`, `systemStatus`), `GET /api/health`, `/admin/system`.

## 2. Modules
Core (settings, CMS pages, menus, footer badges, SEO) · Identity (users, roles, profiles, audit log) ·
Catalog (service categories, services, packages, products, inventory) · Scheduling (stylist hours,
breaks, time-off, slots) · Orders (bookings + shop orders, state machine, history, photos) ·
Finance (payments, wallets, ledger, settlements, refunds) · Support (tickets, messages, notifications) ·
Portfolio (consents, entries, auto-generation) · Blog · Reports.

## 3. Key data model (main tables)
- users (soft delete), roles/permissions, stylist_profiles, audit_logs
- service_categories, services, packages, package_service, products, product_categories
- stylist_working_hours, stylist_time_off
- bookings: customer_id, stylist_id, service_id|package_id, starts_at, ends_at, status, price_rials
  · **no-overlap**: insert inside a transaction with `SELECT … FOR UPDATE` on the stylist's rows for that day
  (MySQL); on PostgreSQL an exclusion constraint on (stylist_id, tstzrange).
- booking_status_history (from, to, actor_id, reason, at)
- order_photos (booking_id, kind: before|after, disk: private, path, uploaded_by)
- shop_orders, shop_order_items
- payments (provider, authority/ref, amount, status, verified_at, raw callback hash)
- wallets (owner_id, type, cached_balance) · ledger_entries (append-only, wallet_id, amount ±,
  type, reference, idempotency_key UNIQUE, related order) · settlements · refunds
- tickets, ticket_messages, ticket_attachments, notifications
- portfolio_consents (customer_id, booking_id, scope, granted_at, withdrawn_at)
- portfolio_entries (before/after public copies, category, service, stylist, published, order)
- blog_posts, blog_categories, tags, pages, settings, menu_items, footer_badges

## 4. Authorization model
Roles: super_admin, stylist, customer (extra staff roles only if explicitly defined).
**Senior stylist («آرایشگر ارشد», 2026-11-05):** not a new role but a flag `User.isSeniorStylist` on a STYLIST (cleared on any
role change; counts only while role = STYLIST). Kept as a flag so every existing STYLIST check, booking party rule and
IDOR filter stays unchanged: for his own bookings a senior is a normal stylist (`/stylist/bookings` = «رزرو تایم‌های من»).
Extra area `/stylist/senior/*`, guarded per page by `requireSeniorStylistPage()` (anyone else → HTTP 403): read-only views of
all stylists' bookings (`/bookings`, detail without customer phone/photos), weekly schedules + unavailable times (without
private notes), all shop orders (no phone/address) and accounting (reconcile status, balances, settlements, ledger; no
reversals, refunds, payouts, CSV or settings). No server actions exist for this area, so it cannot change data. Only an
admin toggles the flag (`setSeniorStylist`, audited as `user.senior_changed`), from /admin/users/[id].
Exception to read-only: cooperation requests (`/stylist/senior/applications`). A senior stylist may approve or reject them like an
admin, and approval creates a STYLIST account (never any other role) in one transaction (`src/lib/applications/service.ts`).
Reviewer rights are re-read from the database in every service call (`reviewerKind`), not taken from the session.
Policies per model: customers see only their own rows; stylists see only bookings/tickets/photos
assigned to them; super_admin sees all, with audit logging on sensitive actions. All checks server-side.

## 5. Booking state machine
pending_stylist_review → awaiting_appointment (stylist accept) | rejected (stylist)
awaiting_appointment → in_progress (stylist marks arrived) | cancelled (customer per policy / admin)
  | reschedule_requested | no_show (stylist/admin)
in_progress → awaiting_final_confirmation (stylist uploads after-photo)
awaiting_final_confirmation → completed (customer confirm, or rule-based auto/admin)
Payment side states: payment_pending, refund_pending, refunded. Every transition records actor + timestamp.
On `completed`: settlement job with idempotency key `booking:{id}:settle` (credit happens once).

## 6. Money flow
Gateway callback → server-side verify with provider → payment row verified → ledger entries in one
DB transaction. Balances = sum(ledger); `cached_balance` updated in the same transaction and checked
by a reconciliation command. No negative balances unless a documented rule allows it.

## 7. Files
`public` disk: portfolio/blog/site images (WebP variants). `private` disk: order photos, ticket
attachments — served only via controller with policy check or temporary signed URL.

## 8. Theme
CSS variables (tokens) for both themes on `:root` / `[data-theme=dark]`; inline head script sets the
theme before paint (localStorage choice, else `prefers-color-scheme`). Black/neutral base, yellow accent.

## 9. Future integrations
Interfaces `PaymentGateway`, `SmsSender`, `AiAssistant` with provider adapters; disabled by default.
