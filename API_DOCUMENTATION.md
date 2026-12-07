# API documentation

All persistent APIs use Appwrite sessions and require a verified email. Mutations require a same-origin `Origin` header, bounded JSON, and server-side validation. Responses are private and must not be cached by clients.

| Method/path | Purpose | Body/behavior |
| --- | --- | --- |
| `GET /api/auth/session` | Resolve session user | Returns null for no/expired session; clears an expired cookie. |
| `GET /api/reconciliation` | Reconcile owned account balances against ledger entry sums | Returns differences in paise only to the verified account owner. |
| `DELETE /api/auth/session` | Clear session cookie | Same-origin only. The sign-out server action also revokes the Appwrite session. |
| `GET /api/workspace` | Load/provision persistent workspace | Requires verified email and PostgreSQL. |
| `GET /api/transactions` | Search and page through owned ledger activity | Supports `page`, `pageSize` (5–50), `search`, `accountId`, `direction`, `status`, `mode`, `dateFrom`, `dateTo`, and `sort` query parameters. Results are private/no-store and ownership-filtered. |
| `PATCH /api/workspace` | Update profile display name | `{ "displayName": "..." }`. |
| `POST /api/workspace` | Reset simulated workspace | `{ "action": "reset-demo-workspace" }`; atomic, confirmation is client-side, and non-demo accounts block the reset. |
| `POST /api/accounts` | Link a synthetic account | `{ "bankId": "sbi", "accountType": "Savings" }`. |
| `DELETE /api/accounts` | Disconnect an unused synthetic account | `{ "accountId": "..." }`; keeps at least one account and rejects accounts with balances/ledger activity. |
| `POST /api/beneficiaries` | Create a UPI beneficiary | `{ "name": "...", "upiId": "..." }`; duplicate UPI IDs are rejected case-insensitively. |
| `PATCH /api/beneficiaries` | Edit an owned UPI beneficiary | `{ "id": "...", "name": "...", "upiId": "..." }`; duplicate UPI IDs are rejected. |
| `DELETE /api/beneficiaries` | Delete an owned beneficiary | `{ "id": "..." }`. |
| `POST /api/budgets` | Create or update a current-month category limit | `{ "category": "...", "limitPaise": 250000 }`; upserts the user's category limit for the current IST month. |
| `DELETE /api/budgets` | Delete a current-month category limit | `{ "category": "..." }`; scoped to the verified user and IST month. |
| `POST /api/payments` | Simulate an Indian payment | `mode` union: UPI/QR takes `upiId`; IMPS/NEFT/RTGS take `accountNumber` and `ifsc`; own transfer takes `destinationAccountId`; bill pay takes `category`. Shared fields: UUID `idempotencyKey`, `sourceAccountId`, positive integer `amountPaise`, `recipient`, optional `remarks`. Unknown mode fields are rejected. |
| `POST /api/goals/contributions` | Simulate transfer into a savings goal | `{ "idempotencyKey": "UUID", "goalId": "...", "sourceAccountId": "...", "amountPaise": 500000 }`. |
| `POST /api/goals` | Create an owned savings goal | `{ "name": "...", "targetPaise": 5000000, "targetDate": "YYYY-MM-DD" }`; target date is optional. |
| `PATCH /api/goals` | Edit an owned savings goal | `{ "id": "...", "name": "...", "targetPaise": 5000000, "targetDate": "YYYY-MM-DD" }`; cannot set a target below amount saved. |
| `DELETE /api/goals` | Delete an owned savings goal | `{ "id": "..." }`; goals with contributions are protected from deletion. |
| `POST /api/recurring-payments` | Create a bill/subscription reminder | `{ "name": "...", "amountPaise": 79900, "frequency": "Monthly", "nextDueDate": "YYYY-MM-DD" }`; reminder only, no automatic payment. |
| `PATCH /api/recurring-payments` | Edit or pause/resume an owned reminder | `{ "id": "...", "name": "...", "amountPaise": 79900, "frequency": "Monthly", "nextDueDate": "YYYY-MM-DD", "active": true }`. |
| `DELETE /api/recurring-payments` | Delete an owned reminder | `{ "id": "..." }`; does not cancel any external subscription. |
| `PATCH /api/notifications` | Mark one or all owned notifications read | `{ "action": "read", "id": "..." }` or `{ "action": "read-all" }`. |
| `DELETE /api/notifications` | Delete one or all owned notifications | `{ "action": "delete", "id": "..." }` or `{ "action": "delete-all" }`. |
| `POST /api/payments/{transactionId}/reverse` | Compensate a successful simulated payment | `{ "idempotencyKey": "UUID" }`; checks ownership and destination balance, writes a compensating ledger transaction, and marks original payment reversed. |

All monetary values crossing APIs are integer paise. No API initiates real money movement. No unauthenticated server workspace API exists.
