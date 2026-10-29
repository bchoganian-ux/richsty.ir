# PROJECT_STATUS — Rich Style

Last updated: 2026-10-28 · Current phase: **Phase One — implemented and tested in the cloud dev environment; awaiting owner approval**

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
- Phase One (foundation) — 2026-10-28, pending approval.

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
- **Not yet run on the owner's Windows PC.**

## Known issues / limitations
- CSP uses `'unsafe-inline'` for scripts (Next.js inline bootstrap). Plan: nonce-based CSP before release (Phase Nine).
- Forbidden pages return HTTP 200 with a "no access" message (Next `forbidden()` is still experimental). No data leaks; revisit later.
- Header nav only has "Home" until Phase Two pages exist.
- Behind a reverse proxy, client IP comes from `X-Forwarded-For`; on hosting it must be set by a trusted proxy only.

## External services
Payment, SMS, AI: not started, no credentials.

## Git
Project folder `C:\Users\Admin\Documents\richsty.ir`. Local git not yet initialized on the PC (needs running commands there). No remote.

## Next recommended action
1. Owner: run the app on the PC (README steps) or allow a Remote Control session so Claude can install, migrate, test and start it on localhost, and init git.
2. After approval: **Phase Two — public website + CMS** (settings, header/footer/menus content, pages: home sections, about, team, contact, legal pages, footer trust badges, SEO fields). Size: large.

## Decisions still open
- Hosting type (shared cPanel/DirectAdmin vs VPS) — needed before Phase Eight/Nine.
- SMS provider (for password reset, OTP, reminders) — needed for password reset.
- Later: payment gateway, commission rates, cancellation/no-show/refund rules, wallet rules, legal texts, real trust badges.
