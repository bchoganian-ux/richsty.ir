# Rich Style — Claude Code Instructions

Rich Style: barber / beauty salon platform (public site, booking, role dashboards,
wallet + ledger, shop, consent-aware before/after portfolio, tickets, blog, CMS).
Full spec: owner's master specification (kept by owner; do not re-paste it into docs).

## Start of every session
1. Read this file, then PROJECT_STATUS.md (and PROJECT_ARCHITECTURE.md when needed).
2. Check `git status` and the real code; fix docs if they disagree with the code.
3. Continue only the phase the owner has explicitly approved. Never auto-start the next phase.

## Phase rules
- Work in the phases listed in PROJECT_STATUS.md. Stop after each phase (and after any
  big refactor, migration or architecture change) and ask the owner for approval.
- End-of-phase report (Persian): done, files changed, tests run, real results,
  known issues/risks, decisions needed, next phase + its size.
- Label features honestly: Implemented / Tested / Partial / Not implemented / Blocked.
  Never claim untested work works. Never fake test, payment or SMS results.

## Communication
- Talk to the owner in Persian. Code, identifiers and docs in English.

## Stack (approved 2026-10-28)
Next.js 16 (App Router, TypeScript, server actions) · Prisma 7 + MariaDB (`@prisma/adapter-mariadb`) ·
Tailwind CSS 4 with tokens in `src/app/globals.css` · Vazirmatn (self-hosted) · lucide-react icons ·
own DB sessions + argon2id (`@node-rs/argon2`) · Zod · Vitest (unit, test DB) + Playwright (e2e).
Windows dev: use `npm.cmd` / `npx.cmd` in PowerShell. Workflow: localhost first, host transfer later (standalone).
Persian-only RTL UI, Jalali dates for display,
Asia/Tehran timezone, money as integer Rials.

## Conventions
- Thin routes/actions; business rules in a service layer; schema validation (Zod / FormRequest) on every input.
- Auth helpers: `getCurrentUser()`, `requireUser()`, `requireRolePage()` (pages), `assertRole()` (actions) in `src/lib/auth/`.
- Order status changes only through the OrderStateMachine (allowed transitions + role).
- Money: integer minor units (BIGINT Rials). Never floats. Ledger is append-only.
- Every wallet/settlement write: DB transaction + row lock + idempotency key.
- Policies/Gates on every protected route and action (server-side; UI hiding is not security).
- Design tokens (CSS variables) for light/dark theme; no hardcoded colours in components.
- Small, focused diffs. Reuse shared components. No new dependency without a reason.

## Security
- Never hardcode or print secrets. `.env` is git-ignored; keep `.env.example` sanitized.
- Validate all input on the server; Eloquent/parameterized queries only; escape output.
- CSRF on, secure cookies, rate limits on auth/forms, security headers.
- Uploads: verify real type (magic bytes), size and dimensions; generated names;
  private order photos on a non-public disk served via authorized/signed URLs.
- Audit log for role/permission changes, financial adjustments, settlements, sensitive admin actions.
- Portfolio publication requires explicit, recorded customer consent.
- If a secret is exposed: stop, report, recommend rotation.

## Database
- Changes only through migrations. Never drop/reset/overwrite a non-local database
  without explicit approval and a tested backup. Soft-delete users; never delete ledger rows.

## Testing
- Automated tests for each phase. Always test: authorization/IDOR, data isolation,
  state transitions, booking overlap + concurrency, ledger invariants, duplicate requests,
  consent gating, both themes. Run the relevant tests before reporting.

## Git
- Repo must be PRIVATE. No push, deploy or publish without owner approval.
- Inspect branch, working tree and staged diff before committing; never commit secrets,
  customer data, `vendor/`, `node_modules/`, build output or uploads.
- No force-push, history rewrite, branch deletion or discarding changes without approval.

## Token efficiency
- Targeted reads/searches; don't re-read large files; don't repeat documented info.
- Concise reports; group related tasks; run the most relevant tests.
