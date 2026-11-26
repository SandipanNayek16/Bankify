# Architecture

## Runtime boundaries

- `app/(auth)` contains Appwrite email/password actions and auth pages.
- `app/api` contains Next.js Route Handlers. Mutating APIs check same-origin requests, validate bounded JSON bodies, verify Appwrite sessions/email verification, and authorize resources by user ID.
- `lib/server` contains workspace provisioning, mock provider adapters, rate limiting, and transactional payment/goal ledger operations.
- `lib/validation/payment.ts` is the mode-discriminated request schema for payment APIs.
- `prisma/schema.prisma` defines the PostgreSQL workspace and ledger models. Migrations add workspace initialization, payment remarks, nonnegative balance/status/amount constraints, opening entries for legacy seeded balances, and a deferred balanced-entry constraint trigger.
- The `app/(root)` page files now render the shared shell with an explicit route type; `components/IndianBankify.tsx` still holds most application state and route-specific page markup, so finer-grained feature extraction remains future work.
- `components/budgets` contains focused budget and savings-goal CRUD experiences.
- `app/api/budgets` and `app/api/goals` expose owner-scoped persistent mutations; `app/api/beneficiaries` supports owner-scoped create, edit, and delete operations.
- `app/api/recurring-payments` manages owner-scoped reminders; active reminders are never paid automatically.

## Workspace initialization

`UserProfile.workspaceInitialized` records whether defaults have been provisioned. A PostgreSQL advisory transaction lock keyed by the full Appwrite user ID serializes provisioning, reset, account changes, payments, and savings contributions. Profile display name is sourced from the database after first creation; a profile edit is not overwritten by later Appwrite account reads. Seeded demo accounts get a balanced opening ledger record. Default rows are provisioned once so deleting a row is persistent.

## Payment lifecycle

The browser submits a stable UUID idempotency key for one payment intent and sends only fields relevant to the selected mode. The server validates the union, verifies the user and account ownership, applies database-backed rate limits, and calls the mock payment provider. A serializable PostgreSQL transaction locks the user's simulated workspace, reserves the idempotency key, conditionally debits the source, credits a linked destination or simulated counterparty, writes balanced ledger entries and audit metadata, then commits. Bounded retries handle Prisma serialization/unique conflicts and look up an already committed result. No payment rail is called.

`GET /api/reconciliation` compares each owned account's stored balance with the sum of its ledger entries. Reversal requests create opposite-signed compensating entries rather than deleting the original ledger movement.

If the server response confirms a payment but a later workspace refresh fails, the UI preserves the receipt and exposes a refresh-only retry. The payment is not submitted again.

## Demo vs persistent modes

Unauthenticated demo data is per-session browser data and is validated when restored. Authenticated data is never restored from or saved to local storage. Optional production providers are disabled; unknown provider settings return an error rather than silently selecting a mock or production adapter.

## Known architecture gaps

- Route pages render the shared shell with an explicit route type; central workspace state and several page sections still live together in `IndianBankify` and should be split into feature components over time.
- Notification read/delete actions are exposed through an owner-scoped API and in-app center. Consent records and audit log browsing are not exposed as user-facing workflows.
- Transaction filtering and PDF generation operate on the loaded workspace data; server-side pagination and export for very large ledgers are future work.
- Payment statuses support the schema vocabulary, but ordinary mock payments currently complete synchronously as successful; pending/failure/reversal orchestration is incomplete apart from the compensating reversal endpoint.
- Account aggregation and actual provider webhooks are not implemented.
