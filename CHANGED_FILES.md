# Changed file inventory — V3 pass

## Updated

- `.env.example`, `.gitignore`, `README.md`, `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.mjs`
- `ARCHITECTURE.md`, `API_DOCUMENTATION.md`, `DEPLOYMENT.md`, `IMPLEMENTATION_STATUS.md`, `SECURITY.md`, `TEST_REPORT.md`, `README.md`
- `app/(auth)/actions.ts`, all root route pages/layout, `app/api/accounts/route.ts`, `app/api/auth/session/route.ts`, `app/api/beneficiaries/route.ts`, `app/api/budgets/route.ts`, `app/api/goals/route.ts`, `app/api/goals/contributions/route.ts`, `app/api/payments/route.ts`, `app/api/recurring-payments/route.ts`, `app/api/workspace/route.ts`, `app/globals.css`
- `components/IndianBankify.tsx`, `components/budgets/BudgetManager.tsx`, `components/budgets/SavingsGoalManager.tsx`, `components/payments/RecurringPaymentsManager.tsx`, `tests/e2e/demo.spec.ts`
- `components/notifications/NotificationCenter.tsx`, `app/api/notifications/route.ts`
- `lib/auth.ts`, `lib/demo-bank.ts`, `lib/finance.ts`, `lib/finance.test.ts`, `lib/providers.ts`, `lib/server/banking-provider.ts`, `lib/server/goals.ts`, `lib/server/payments.ts`, `lib/server/workspace.ts`
- `package.json`, `package-lock.json`, `.github/workflows/quality.yml`
- `prisma/schema.prisma`, `prisma/migrations/20261126000000_recurring_payment_owner/migration.sql`

## Added

- `CHANGED_FILES.md`
- `app/api/payments/[transactionId]/reverse/route.ts`
- `app/api/reconciliation/route.ts`
- `lib/server/reconciliation.ts`
- `lib/validation/payment.ts`, `lib/validation/payment.test.ts`
- `prisma/migrations/20261125000000_workspace_and_remarks/migration.sql`
- `playwright.config.ts`, `vitest.integration.config.mjs`
- `tests/e2e/demo.spec.ts`, `tests/integration/ledger.test.ts`

## Removed after confirming no imports from active application code

- `assets/tailwind.config.ts`
- `constants/index.ts`
- `components/AnimatedCounter.tsx`, `components/Category.tsx`, `components/common.tsx`, `components/Copy.tsx`, `components/DoughnutChart.tsx`, `components/Pagination.tsx`
- `components/bank/BankCard.tsx`, `components/bank/BankDropdown.tsx`, `components/bank/BankInfo.tsx`, `components/bank/BankTabItem.tsx`
- `components/nav/Footer.tsx`, `components/nav/MobileNav.tsx`, `components/nav/RightSidebar.tsx`, `components/nav/Sidebar.tsx`
- `components/transaction/RecentTransactions.tsx`, `components/transaction/TransactionHistoryTable.tsx`, `components/transaction/TransactionTable.tsx`
- `components/ui/button.tsx`, `components/ui/dialog.tsx`, `components/ui/form.tsx`, `components/ui/input.tsx`, `components/ui/label.tsx`, `components/ui/progress.tsx`, `components/ui/select.tsx`, `components/ui/sheet.tsx`, `components/ui/table.tsx`, `components/ui/tabs.tsx`, `components/ui/textarea.tsx`

All paths are relative to the project root. The original `lib/bank-directory.ts`, locally bundled bank marks, and existing dashboard visuals were retained.

## Visual and motion refinement

- Updated `app/globals.css` and `components/IndianBankify.tsx` with premium surface styling, scroll-triggered staggered reveals, refined account and transaction interactions, chart and button motion, notification overlay stacking, and reduced-motion handling.


- Follow-up in `app/globals.css`: removed full-page/section fades to prevent click and navigation flicker while keeping local interaction and scroll motion.

- Updated `tests/integration/ledger.test.ts` so database integration tests skip cleanly when `TEST_DATABASE_URL` is absent and run normally when configured.

- Updated `components/IndianBankify.tsx`, `components/notifications/NotificationCenter.tsx`, and `components/payments/RecurringPaymentsManager.tsx` with explicit non-submit button types; preserved form submit semantics. Added a browser regression in `tests/e2e/demo.spec.ts`.
