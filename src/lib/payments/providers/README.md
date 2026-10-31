# Payment providers

Status: **no real gateway is integrated.** The owner has not chosen a provider or supplied merchant credentials.

Only `fake.ts` exists. It is selected with `PAYMENT_PROVIDER=fake` and runs only when `NODE_ENV !== "production"`
or the database name ends with `_test` (the e2e suite). It is never available on a real production database.

## Adding a real provider

Implement `PaymentGateway` (`../gateway.ts`) in a new file here and register it in `getGateway()`:

- `createPayment({ amountRials, callbackUrl, description })` → `{ authority, redirectUrl }`
- `verify({ authority, amountRials })` → server-to-server verification; return `ok: false` on any doubt.

Rules the payment service already enforces (do not move them into adapters):
server-side verification only, amount must equal the stored amount, one ledger transaction per payment
(idempotency key `payment:<id>`), repeated callbacks do nothing, failures are audited.

Planned environment variables (names only; never commit values):

| Provider | Variables |
|---|---|
| Zarinpal | `PAYMENT_PROVIDER=zarinpal`, `ZARINPAL_MERCHANT_ID`, `ZARINPAL_SANDBOX=true/false` |
| IDPay | `PAYMENT_PROVIDER=idpay`, `IDPAY_API_KEY`, `IDPAY_SANDBOX=true/false` |
| Bank IPG (e.g. Mellat/Saman) | `PAYMENT_PROVIDER=<bank>`, `<BANK>_TERMINAL_ID`, `<BANK>_USERNAME`, `<BANK>_PASSWORD` |

Amounts are integer Rials in this app; convert only inside the adapter if the provider expects Toman.
