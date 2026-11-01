# Security review — Rich Style (Phase 9, 2026-11-01)

Scope: the whole application code at the end of Phase 8 plus the Phase 9 fixes; dependencies (`npm audit`); git history.
Method: code reading against the project's security rules (CLAUDE.md), an automated authorization inventory, unit + e2e tests
(including IDOR, CSP and HTTP-status checks) against the production build. **Not done:** an external penetration test, a review
by a second person, load testing, or any check on a real host (nothing is deployed). Treat this as a developer self-review.

Severity: High = exploitable to read/modify other users' data or money; Medium = weakens a control; Low = defence in depth / hygiene.

## Findings and fixes

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | Client IP for rate limits and audit was read from the **leftmost** `X-Forwarded-For` entry, which the client controls → per-IP rate limits (login, register, 2FA, contact, booking, checkout) could be bypassed by sending a fake header. | Medium | **Fixed + tested.** `src/lib/request-ip.ts` takes the entry added by the outermost trusted proxy (`TRUST_PROXY` hops, default 1; 0 = ignore the header). Per-account limits were never affected. |
| 2 | Open redirect: `safeRedirectPath` accepted `/<TAB>/evil.com` (browsers strip tab/newline → `//evil.com`). Used for `?next=` after login. | Medium | **Fixed + tested.** Whitespace, control characters and backslashes anywhere now reject the path. |
| 3 | `sharp` 0.34.5 bundled libvips/libheif/librsvg versions with published CVEs (image parsing of uploaded files). | High (upstream, not shown exploitable here: uploads are type-checked by magic bytes and re-encoded) | **Fixed.** sharp 0.35.5; `npm audit`: 0 vulnerabilities. |
| 4 | CSP allowed `'unsafe-inline'` scripts (static header in next.config). An HTML-injection bug anywhere would have become script execution. | Medium (defence in depth; no injection point found) | **Fixed + tested.** Per-request nonce CSP in `src/proxy.ts`: `script-src 'self' 'nonce-…' 'strict-dynamic'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. e2e checks: header present with a fresh nonce on every request, no CSP violations in the console on public pages and dashboards. |
| 5 | Pages a role may not open answered **HTTP 200** with a "no access" message (no data leaked, but monitoring/crawlers and tests could not tell). | Low | **Fixed + tested.** `forbidden()` (Next `authInterrupts`) → `app/forbidden.tsx` with HTTP 403. Records of other users still answer 404 (no existence leak). |
| 6 | `TRUST_PROXY` was not documented in `.env.example`. | Low | **Fixed** (`.env.example`, `docs/DEPLOYMENT.md`). |

## Checked and found OK
- **Authorization inventory** (`tests/unit/authz-inventory.test.ts`): every exported server action (90+) and every route handler reaches
  a server-side guard (`requireUser` / `assertRole` / `requireRolePage` or a service that checks the viewer), or is on a short, explained public allowlist
  (login, register, contact form, public media, health, payment callback). The test fails if a new action skips this.
- **IDOR**: bookings, booking photos, orders, tickets, ticket attachments, wallets, settlements and portfolio originals are filtered by the viewer
  in the service layer; e2e tests try other users' ids and expect 404.
- **Sessions**: random 256-bit token, only its SHA-256 stored; cookie `httpOnly`, `sameSite=lax`, `secure` in production; 30-day sliding expiry; logout and
  deactivation remove sessions. Passwords: argon2id (19 MiB, t=2). Admin 2FA (TOTP) secrets encrypted with AES-256-GCM (`TOTP_ENCRYPTION_KEY`).
- **CSRF**: mutations are server actions (Next checks Origin vs Host) or POST route handlers with the same session cookie (`sameSite=lax`); no state change on GET.
- **Injection**: Prisma queries only; the few raw queries (`SELECT … FOR UPDATE`) use tagged templates (parameterized). No `dangerouslySetInnerHTML`
  except escaped JSON-LD and the fixed theme script. Blog Markdown is rendered without raw HTML.
- **Uploads**: magic-byte type check, size and pixel limits, re-encoded by sharp (metadata stripped), random names, stored outside the web root;
  private files served only after an authorization check with `Cache-Control: no-store`.
- **Money**: integer Rials (BigInt), append-only ledger, row locks + idempotency keys on wallet/settlement/payment writes, reconciliation check;
  the fake gateway only runs in development or against a `*_test` database. Payment callbacks are verified server-side; forged callbacks are tested.
- **Rate limits** (DB-backed): login, register, 2FA, password change, contact, booking, checkout, payment start, ticket create/reply.
- **Logging**: fields named like password, token, secret, cookie, authorization, hash, OTP or key are redacted (phone numbers are not redacted by the logger — callers avoid logging them); error pages show only a digest.
- **Secrets in git history**: no `.env`, keys or real passwords were ever committed. `.env.example` is sanitized.
- **Portfolio consent**: publication requires a recorded customer consent; withdrawing unpublishes at once and makes the public copies 404, the record is kept.

## Remaining risks (accepted or open)
| Risk | Severity | Notes / recommendation |
|---|---|---|
| Styles keep `'unsafe-inline'` in the CSP | Low | React `style={…}` attributes cannot carry a nonce. CSS injection cannot run scripts; revisit if a CSS-in-JS change makes nonces possible. |
| No external penetration test | Medium | Recommended before handling real payments. |
| No real payment gateway yet | — | Online payment must stay off (`PAYMENT_PROVIDER` empty). The gateway integration needs its own review (callback signature/verification, amount checks, idempotency) when a provider is chosen. |
| Phase Five finance rules still open (commission, refund policy, wallet top-up) | Medium (business) | Code applies no invented rules; owner decisions needed before go-live. |
| DB-backed rate limits | Low | Fine for one server; a very large brute-force from many IPs is only slowed per account. Consider a WAF / panel-level limits on the host. |
| Backups contain personal data | Medium | Keep `BACKUP_DIR` outside the web root with tight permissions; off-server copies must be encrypted or stored privately. |
| `TOTP_ENCRYPTION_KEY` loss | Medium | Losing it disables admin 2FA logins (recovery = re-enroll via DB/admin). Store it in a password manager. |
| Session cookie lifetime 30 days | Low | Acceptable for customers; admins can log out other sessions by changing the password. |
| Host not yet chosen | — | Header/HTTPS/proxy behaviour must be re-checked on the real host (DEPLOYMENT.md §6). |
