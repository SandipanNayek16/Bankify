# Security notes

## Implemented safeguards

- Appwrite session cookie is `HttpOnly`, `SameSite=Lax`, path `/`, and `Secure` in production; it expires with the Appwrite session.
- Expired cookies are cleared from a Route Handler, not from a read-only Server Component context. Authentication-service outages are treated as unavailable rather than automatically logging the user out.
- Every persistent workspace/payment/account/beneficiary/contribution route requires an authenticated, email-verified user. Database queries include the current user ID for resource ownership.
- Mutating routes check the request origin, bound JSON body size, and validate with Zod.
- Shared PostgreSQL rate-limit buckets cover authentication actions, payment attempts, account changes, beneficiary, budget, goal and recurring-reminder mutations, and savings contributions.
- Budget, savings-goal, and beneficiary mutations require verified sessions, same-origin requests, bounded validated input, per-user ownership filters, and database-backed rate limits.
- Payment requests use durable per-user idempotency keys and payload hashes. Ledger writes use serializable transactions, advisory locks, conditional debits, and PostgreSQL checks for nonnegative balances and balanced entries.
- Browser retries retain only an opaque payment idempotency UUID in per-tab `sessionStorage`; no payment fields or authenticated balances are persisted there.
- Account numbers are not persisted by the mock payment flow; account display uses masked identifiers. No bank passwords, OTPs, UPI PINs, Aadhaar, or PAN are requested.
- Response security headers include frame denial, MIME sniffing protection, a strict referrer policy, restricted browser permissions, and production HSTS.
- CSV export escapes spreadsheet formulas.

## Limits and deployment responsibilities

- Appwrite endpoint/project settings and PostgreSQL credentials must be configured securely. Keep server secrets out of `NEXT_PUBLIC_*` variables.
- Rate limiting depends on PostgreSQL availability; authentication actions fail closed if the shared limit store is unavailable.
- The app has no external payment or account-aggregation integration. Production provider selection remains disabled, and webhook signature handling is therefore not implemented.
- PDF statements are generated client-side from the loaded simulated workspace and carry a DEMO / SIMULATED watermark; they are not bank-issued statements. Complete audit retention policies, key-management/encryption for a future provider, CSP nonce strategy, and third-party security review are not complete.
- Demo reset deletes simulated financial rows only. It must not be adapted to production accounts without an independently reviewed retention and authorization model.
- The application has not been independently assessed for RBI requirements or production banking certification. No such compliance is claimed.

## Reporting a vulnerability

Do not include real bank credentials or financial identifiers in bug reports. Use synthetic accounts and a disposable test database.
