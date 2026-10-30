# PROJECT_STATUS — Rich Style

Last updated: 2026-10-30 · Current phase: **Phase Two (2A + 2B) — done, awaiting owner approval**. Next: Phase Three (not started; needs approval).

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
- Phase 2B (public pages + admin-managed content) — 2026-10-30, pending approval.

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

## Phase 2B — public pages + content management — DONE (2026-10-30), awaiting owner approval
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
| Password reset | **Blocked** | needs an SMS (or email) provider; table exists. Until then the admin will reset passwords (Phase Three) |
| Admin 2FA | Not implemented | planned with admin tools (Phase Three) |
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
- CSP uses `'unsafe-inline'` for scripts (Next.js inline bootstrap). Plan: nonce-based CSP before release (Phase Nine).
- Forbidden pages return HTTP 200 with a "no access" message (Next `forbidden()` is still experimental). No data leaks; revisit later.
- Legal pages are drafts with placeholder text; the owner and a legal adviser must write/review them before publishing. The site makes no legal-compliance claim.
- Server-action body limit raised to 6 MB for image uploads (applies to all actions; auth and contact stay rate-limited).
- Uploaded files live on local disk (`UPLOAD_DIR`); back them up together with the database. Replaced/deleted images are removed.
- Contact messages are not forwarded by email/SMS (no provider yet); the admin reads them in /admin/messages.
- Team members are public profiles, only optionally linked to stylist accounts (deeper stylist profiles come later).
- `next start` warns that it does not match `output: standalone` (e2e uses it on purpose; production will use `node .next/standalone/server.js`).
- Behind a reverse proxy, client IP comes from `X-Forwarded-For`; on hosting it must be set by a trusted proxy only.

## External services
Payment, SMS, AI: not started, no credentials.

## Git
Project folder `C:\Users\Admin\Documents\richsty.ir`. Local git on branch `main` (Phase One commit `fe207c1`). No remote. `AGENTS.md` is generated by `next dev` and intentionally left uncommitted.

## Next recommended action
1. Owner: review Phase Two on localhost (/, /about, /team, /contact, /admin/*), replace placeholder texts, add real team members, write the legal texts (with a legal adviser) and publish them, add only real trust badges.
2. Optional: set `IP_HASH_SALT` in `.env` to a long random value if contact-message IP hashes are wanted.
3. After approval: **Phase Three** (per the owner's plan; includes admin user tools such as admin password reset and admin 2FA). Not started.

## Decisions still open
- Hosting type (shared cPanel/DirectAdmin vs VPS) — needed before Phase Eight/Nine.
- SMS provider (for password reset, OTP, reminders) — needed for password reset.
- Real business texts, legal texts and trust badges (owner).
- Later: payment gateway, commission rates, cancellation/no-show/refund rules, wallet rules, legal texts, real trust badges.
