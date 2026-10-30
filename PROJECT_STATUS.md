# PROJECT_STATUS — Rich Style

Last updated: 2026-10-30 · Current phase: **Phase 2A (CMS settings + menus) — done, awaiting owner approval**. Next: Phase 2B (not started; needs approval).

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
- Phase 2A (CMS settings + header/footer menus) — 2026-10-30, pending approval.

## Phase 2A — CMS settings + menus — DONE (2026-10-30), awaiting owner approval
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
- Header/footer menus are admin-editable, but only "Home", login and register pages exist until 2B adds public pages.
- `next start` warns that it does not match `output: standalone` (e2e uses it on purpose; production will use `node .next/standalone/server.js`).
- Behind a reverse proxy, client IP comes from `X-Forwarded-For`; on hosting it must be set by a trusted proxy only.

## External services
Payment, SMS, AI: not started, no credentials.

## Git
Project folder `C:\Users\Admin\Documents\richsty.ir`. Local git on branch `main` (Phase One commit `fe207c1`). No remote. `AGENTS.md` is generated by `next dev` and intentionally left uncommitted.

## Next recommended action
1. Owner: review Phase 2A on localhost (`/admin/settings`, `/admin/menus`) and replace the placeholder texts with real business info.
2. After approval: **Phase 2B — public pages** (home sections, about, team, contact, legal pages, footer trust badges, SEO fields). Size: large. Not started.

## Decisions still open
- Hosting type (shared cPanel/DirectAdmin vs VPS) — needed before Phase Eight/Nine.
- SMS provider (for password reset, OTP, reminders) — needed for password reset.
- Later: payment gateway, commission rates, cancellation/no-show/refund rules, wallet rules, legal texts, real trust badges.
