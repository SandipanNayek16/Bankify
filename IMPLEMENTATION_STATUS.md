# V3 implementation status

## Completed in this pass

- Mode-discriminated payment Zod schema rejects irrelevant/blank rail fields and validates exact mode fields.
- Payment remarks persist to `LedgerTransaction` and round-trip into the workspace.
- Payment idempotency keys are stable for a payment fingerprint, reused after uncertain network outcomes, reset for changed intents, and resolved after serialization/unique conflicts with bounded retries.
- Successful-payment refresh failures preserve the receipt and expose refresh-only retry; savings contribution retries follow the same idempotency and refresh separation.
- Custom accessible confirmation dialog replaces native `window.confirm` for reset, transfers, payments, and bill payment. Main payment submit disables while processing.
- Appwrite session expiration no longer mutates cookies from read-only contexts; the session route clears an expired cookie and distinguishes service outage.
- Verified-email enforcement covers persistent workspace/payment/account/beneficiary/contribution APIs.
- Signed-in workspace errors do not fall back to browser demo records; authenticated financial state is not written to local storage.
- Profile display name remains database-authoritative after first provisioning. Default rows are initialized once using `workspaceInitialized` and collision-safe full user IDs.
- Demo reset is protected by a user-level transaction lock and reset/reprovisioning is atomic; it is rejected if non-demo accounts exist.
- Seeded accounts receive balanced opening ledger entries. Legacy accounts with balances and no ledger activity are backfilled by migration.
- PostgreSQL guards nonnegative balances, nonzero entries, supported statuses, and deferred ledger balance; payment and savings writes share a transaction lock.
- Safe BigInt conversion rejects paise values outside JavaScript's safe integer range.
- Added compensating reversal endpoint for successful simulated payment transactions.
- Added an owner-scoped ledger reconciliation endpoint and PostgreSQL integration scenario.
- Added database-backed authentication rate limits and response security headers.
- Unknown provider configurations fail closed.
- Savings goal contributions now accept a user-selected paise-accurate amount within the server limit rather than forcing ₹5,000.
- Transaction receipt actions are real keyboard-accessible buttons; uncapped spending categories show no-limit status instead of false 100% utilization.
- Browser-only demo references and account masks use Web Crypto randomness.
- Monthly budget create/update/delete works in both browser demo and verified PostgreSQL workspaces, with current-IST-month handling and category case-insensitive updates.
- Savings goals support multiple goals, create/edit/delete, optional target dates, configurable contributions, and deletion/target safeguards that preserve contributed value.
- Beneficiaries support create/edit/delete, client and server duplicate checks, and owner-scoped server mutations.
- Signed-in transaction history now uses an owner-scoped, rate-limited server query with search, account, direction, status, method, IST date range, and page filters; guest mode has local pagination.
- Demo QR codes are generated with an app-specific payload, decoded through camera, image upload, or manual paste, and explicitly reject standard external UPI QR payloads. A scan only fills payment details; the user must review and confirm through the existing simulated payment flow.
- Added a trust center showing the active demo/session mode, storage boundary, synthetic account count, and payment/data safeguards.
- Transaction history supports account, cash-flow, method, status, date-range, search, and sort filters.
- PDF statements download in demo and authenticated views with period, account opening/closing balance summaries, transaction details, and DEMO / SIMULATED watermark.
- Dashboard shows deterministic local largest-category and month-over-month spending insights; no financial data is sent to an AI service.
- Added a GitHub Actions quality workflow with an ephemeral PostgreSQL service, migration application, and database integration tests.
- Recurring bill/subscription reminders now support create, edit, pause/resume, delete, and due/overdue summaries in demo and verified persistent workspaces. They never pay automatically or claim to cancel external subscriptions.
- Recurring reminder rows now have a database foreign key to their owner profile with cascade cleanup.
- In-app notification center now supports read, read-all, delete, and delete-all in browser demo and verified server workspaces; payment and savings contribution notices are written transactionally with their ledger operations.
- Lint now includes test and project configuration files as well as runtime source.
- Removed unreferenced starter components and unnecessary TypeScript exclusions after confirming those components only referenced one another.
- Added payment schema tests, PostgreSQL integration test harness, Playwright demo/mobile smoke tests, API/setup/security/deployment docs.

## Still incomplete from the V3 request

- Navigation currently keeps the workspace shell mounted and selects route content from `usePathname()` in `components/IndianBankify.tsx`. The route page files remain empty markers; moving each screen into route-level components is still incomplete.
- Beneficiary bank-account/IFSC details, favorites, and dedicated directory/search management are not implemented; current CRUD handles UPI beneficiaries.
- The QR scanner uses browser camera permissions and image upload; browser support and physical-device camera behavior still need a manual device check. QR payloads are not UPI interoperable by design.
- Budget history across prior months and savings-goal withdrawal/contribution history are not implemented.
- Reminder delivery outside the app, budget warning generation, failure/reversal notifications, and automatic schedule advancement after a payment are not implemented.
- Transaction search/filter/sort, signed-in server pagination, and watermarked PDF statement export are implemented; transaction-detail editing and PDF receipt downloads are not done.
- Dashboard insights are deterministic and based on loaded transactions; full historical trends and bank-wise analytics are not done.
- Calculators do not yet include compound-interest and loan schedules/robust overflow UX.
- AI-powered insights are not implemented; deterministic local insights are the only insight mode and send no data externally.
- Authentication E2E coverage, session expiry, verification/recovery flows, formal accessibility audit, and multi-user isolation integration coverage need configured Appwrite/PostgreSQL test services.
- PostgreSQL integration tests were not executable in this local environment because `TEST_DATABASE_URL` is not configured and PostgreSQL/Docker tooling is absent. GitHub Actions now provisions an isolated PostgreSQL service and runs migrations plus integration tests.
- Original repository licensing and logo permissions still require owner/legal review before public redistribution.
