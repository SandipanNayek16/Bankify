# Bankify India

Bankify India is a portfolio application for exploring Indian personal-finance workflows. It preserves the Bankify-inspired dashboard and uses simulated Indian accounts and payment rails. No real bank account is connected and no real payment is initiated.

## Current capabilities

- Browser demo mode with isolated per-tab session data and validated local demo saves.
- Optional Appwrite email/password authentication with email verification.
- Optional PostgreSQL workspace using Prisma and integer paise.
- Demo bank linking, UPI/IMPS/NEFT/RTGS/own-account/bill-pay transactions, idempotency, transaction receipts, beneficiary management, monthly budget management, savings-goal management, recurring bill/subscription reminders, and local-only QR payments.
- Searchable Indian bank directory and locally stored logo assets.
- Dashboard with local spending insights, account list, transaction search/filters/date range/sorting, signed-in server-side transaction pagination, calculator tools, light/dark themes, mobile navigation, CSV export, watermarked PDF statements, and a trust center.
- Server-side email-verification checks, origin checks for mutations, body-size limits, shared PostgreSQL rate limits, and simulated-payment audit records.

The V3 work hardens payments, sessions, profile provisioning, demo reset, and ledger consistency. QR payloads are restricted to Bankify's simulated format; they do not create real UPI payment links. The shared application shell and most route-specific JSX still reside in `components/IndianBankify.tsx`; a complete feature-folder extraction remains future work. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Stack

Next.js 16, React 19, TypeScript, custom CSS, Appwrite, PostgreSQL, Prisma 7, Zod, Vitest, and Playwright.

## Local setup

Requirements: Node.js 20.19+ (or 22.12+) and PostgreSQL 15+.

1. Copy `.env.example` to `.env.local` and configure the values below.
2. Install packages: `npm ci`.
3. Apply migrations: `npm run db:migrate`.
4. Start the app: `npm run dev` and open [http://localhost:3000](http://localhost:3000).

Browser demo mode works without Appwrite or PostgreSQL. Authenticated workspace operations require both Appwrite and PostgreSQL. The app fails closed for unknown banking/payment provider names; `mock` is the only functioning provider.

## Environment variables

| Variable | Required for | Notes |
| --- | --- | --- |
| `APP_URL` | Auth verification/recovery links | Public app origin; HTTPS in production. |
| `APPWRITE_ENDPOINT` | Authentication | Appwrite endpoint URL. |
| `APPWRITE_PROJECT_ID` | Authentication | Appwrite project ID. |
| `APPWRITE_API_KEY` | Reserved | Optional admin client key; current app flows do not use it. Never expose it to browser code. |
| `DATABASE_URL` | Persistent workspace/ledger | PostgreSQL connection string. |
| `BANKING_PROVIDER` | Optional | `mock` (default) works; `production` remains disabled. Unknown values fail closed. |
| `PAYMENT_PROVIDER` | Optional | `mock` (default) works; `production` remains disabled. Unknown values fail closed. |
| `TEST_DATABASE_URL` | Integration tests | Disposable migrated PostgreSQL database; its name must contain `test`. Never point this at production. |

Provider credentials in `.env.example` marked “reserved” are not used by current adapters. Setu/Finvu and RazorpayX adapters are not implemented.

## Demo and authentication

Use the app without signing in for isolated browser demo data. Local storage contains only that demo state and UI preferences. A signed-in session always loads from PostgreSQL; if the server workspace is unavailable, the app shows an error/retry screen instead of falling back to local demo balances. Email verification is required for persistent financial APIs.

All banking and payment operations are simulated. Do not enter real banking passwords, OTPs, UPI PINs, Aadhaar numbers, or PAN numbers.

## Tests

```powershell
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run test:e2e
npm run build
```

GitHub Actions runs these checks against an ephemeral PostgreSQL service, applies migrations, and executes the ledger integration suite. Local integration runs need the isolated test database described below.

Integration tests require a separate database, migrations applied to it, and `TEST_DATABASE_URL` set. E2E tests start a local Next dev server and require the Playwright Chromium browser installed with `npx playwright install chromium`.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel, Appwrite, and PostgreSQL setup. Production payment initiation is intentionally unavailable. The app is a demo/portfolio project and does not claim RBI approval, regulated financial-advice status, or production banking certification.

## Licensing and assets

Review the upstream Bankify repository license and every bundled logo/image license before redistribution. The bank logo files are included as nominative brand marks for directory identification; this project does not claim ownership or bank endorsement. Do not publish until source-code and asset permissions have been confirmed. See [SECURITY.md](SECURITY.md).
