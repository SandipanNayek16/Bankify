# Test report

Recorded on 25 November 2026 in an isolated verification copy using Node.js 24.11.1 and npm 11.6.2. The original folder's running Next dev server held its Windows SWC binary open during the first `npm ci` attempt (`EPERM`). After syncing the final package manifest/lockfile, `npm ci` passed in the isolated copy. npm emitted ESLint 10 peer-range warnings from the current React/import/a11y plugins bundled by `eslint-config-next`; the project's ESLint CLI run still passed.

## Results

| Command | Result |
| --- | --- |
| `npm ci` | Pass in isolated copy: 518 packages added; 0 audit vulnerabilities. |
| `npm run typecheck` | Pass with all remaining TypeScript source included. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 16 tests across 2 files, including payment schema/UPI/IFSC and IST month helper cases. |
| `npm run test:e2e` | Pass: 12 Playwright tests for demo routes, mobile navigation, keyboard-operable receipts, filters, budget/goal/beneficiary/recurring reminder CRUD, notification actions/persistence, and PDF download. |
| `npm run build` | Pass in the active project workspace; Next.js produced a production build including payment reversal and ledger reconciliation endpoints. |
| `npm audit` | Pass: 0 vulnerabilities reported. |
| `npx prisma validate` | Pass with a local placeholder URL; Prisma schema syntax is valid. No database connection was attempted. |
| `npm run test:integration` | Blocked: `TEST_DATABASE_URL` is not configured; four PostgreSQL scenarios were skipped and setup failed as designed. |
| `npm run db:migrate` | Blocked: Prisma reported `Connection url is empty`; no `DATABASE_URL` is configured. |

The E2E suite covers unauthenticated demo flows only. Authenticated APIs, database migrations, concurrent ledger behavior, Appwrite verification/recovery, and multi-user isolation were not runtime-verified because no Appwrite or PostgreSQL test credentials were available. Do not treat skipped database checks as passing integration coverage.

## Follow-up verification — 26 November 2026

After fixing the receipt action, budget utilization for uncapped categories, and the fixed savings contribution amount, checks were rerun in the project workspace:

| Command | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 16 tests across 2 files. |
| `npm run test:e2e` | Pass: 11 browser tests including budget/goal/beneficiary/recurring-payment CRUD, duplicate prevention, transaction filters, receipts, and PDF download. |
| `npm run build` | Pass. |
| `npm ci` | Pass: 542 packages installed; zero audit vulnerabilities. Existing ESLint 10 peer-range warnings remain from eslint-config-next plugins. |
| `npm audit` | Pass: 0 vulnerabilities reported. |
| `npx prisma validate` | Pass with a placeholder PostgreSQL URL; no connection attempted. |
| `npm run test:integration` | Blocked: `TEST_DATABASE_URL` is not configured, and PostgreSQL/Docker tooling is absent locally. |
| GitHub Actions PostgreSQL workflow | Configured but not executed remotely in this session. |

After adding the notification center, the first 12-worker E2E run overloaded local Next dev startup and one page remained in its loading state. Playwright was capped at four local workers (two in CI); the rerun passed all 12 tests.

GitHub Actions now provisions PostgreSQL, applies migrations, and executes the ledger integration suite. That remote workflow has not yet been run.

## Whole-project verification — 26 November 2026

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 16 tests across 2 files. |
| Playwright demo suite | Pass: 12/12 against the running local server. The default command could not start a second Next dev server while the existing server held the `.next` lock, so the same suite was run against the existing server. |
| Production build | Pass in an isolated project copy so the active dev server remained available. |
| `npm audit` | Pass: 0 vulnerabilities. |
| `npx prisma validate` | Pass. |
| PostgreSQL integration suite | Blocked: `TEST_DATABASE_URL` is unset and no local PostgreSQL/Docker tooling is available. Four ledger scenarios remain unexecuted. |
| Route smoke check | Pass: all 12 application and authentication routes returned HTTP 200 with no browser runtime errors. |
| Mobile layout at 390 px | Found and fixed a sidebar positioning override that caused horizontal overflow on five dashboard routes; all seven dashboard routes now fit the viewport. |

Authenticated Appwrite flows and database-backed financial operations remain unverified because no Appwrite credentials or PostgreSQL test database are configured in this environment.

### Verification rerun after whole-project fixes — 26 November 2026

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 20 tests across 3 files, including four same-origin request validation cases. |
| Playwright demo suite | Pass: 12/12 against the already-running local server. |
| Production build | Pass from an isolated copy containing the latest `app` and `lib` sources. |
| Same-origin API smoke test | Pass: a signed-out same-origin payment request reached auth and returned 401; a foreign-origin request returned 403; same-origin logout returned 200. |
| PostgreSQL integration suite | Still blocked: `TEST_DATABASE_URL` and local PostgreSQL/Docker are unavailable. |

The whole-project scan found and fixed two defects: the mobile sidebar positioning override that caused horizontal page overflow at 390 px, and CSRF origin checks comparing against Next.js's normalized `localhost` request URL instead of the browser's forwarded host. The origin comparison is now centralized in `lib/server/http.ts` and covered by unit tests. Authenticated database flows and Appwrite integration remain unverified without their external configuration.

## Visual and motion refinement — 26 November 2026

Updated `components/IndianBankify.tsx` and `app/globals.css` to give the existing Bankify dashboard a more polished, tactile fintech feel while retaining its layout, data, and interactions. Added intersection-based staggered reveals for dashboard cards and panels, richer glass and gradient surfaces, account-row focus feedback, transaction-row emphasis, icon lift, button sheen, and a subtle chart glint. The notification layer now sits above the animated page layer so it remains clickable. Reduced-motion users skip reveal setup and receive static surfaces.

Verification after the changes:

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 20 tests. |
| Playwright demo suite | Pass: 12/12, including notification actions and persistence. |
| Production build | Pass in an isolated copy while leaving the active development server running. |
| Desktop and 390 px mobile visual smoke checks | Pass: no page overflow and no runtime errors. |
| Scroll reveal check | Pass: all 7 dashboard targets become visible after scrolling. |
| Reduced-motion mobile check | Pass: no reveal classes or transition duration; page remains within the 390 px viewport. |

## Click flicker follow-up — 26 November 2026

Removed page-wide and section-wide opacity/transform entrance animations that made navigation and frequent state updates feel like a flash. Local scroll reveals, chart polish, button feedback, and hover interactions remain. Verified a route change reports no page-level entrance animation, and notification actions remain clickable on a 390 px viewport.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| Playwright demo suite | Pass: 12/12. |
| Production build | Pass in an isolated copy. |
| Mobile notification click smoke test | Pass at 390 px with no overflow or runtime errors. |

## Whole-project follow-up — 26 November 2026

A final route, responsive, API, and automation pass after the visual/flicker updates found that the PostgreSQL integration suite reported a failed suite when `TEST_DATABASE_URL` was absent, even though the database cases could not run. Updated the suite to skip cleanly only when the test database URL is absent; configured runs continue to execute all four integration scenarios and still fail on real database/test errors.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 20 tests. |
| `npm run test:integration` | Pass as a clean skip: 4 database tests skipped because `TEST_DATABASE_URL` is not configured. No PostgreSQL integration behavior was verified locally. |
| Playwright demo suite | Pass: 12/12. |
| `npm audit` | Pass: 0 vulnerabilities. |
| `npm audit --omit=dev` | Pass: 0 production dependency vulnerabilities. |
| `npx prisma validate` | Pass. |
| Production build | Pass in isolated build workspace. |
| Route and responsive smoke check | Pass: 12 application/auth routes at 1440 px and 390 px; no overflow, non-200 routes, or browser runtime errors. |
| Protected API smoke check | Pass: unauthenticated `/api/workspace` and `/api/reconciliation` return 401. |

Authentication against Appwrite and database-backed ledger behavior remain external-configuration blockers. The active application otherwise passed the local demo, UI, build, and static quality checks performed here.

## Button navigation regression — 27 November 2026

Added explicit `type="button"` to non-submit controls across the application. Kept `type="submit"` on actual form actions, including the beneficiary editor’s save action. This prevents browser-default form submission from turning ordinary UI clicks into document navigation when controls are rendered within forms. Added a Playwright regression that exercises theme toggle, bank-link dialog, client-side navigation, and reset confirmation while asserting that no extra document request occurs.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm test` | Pass: 20 tests. |
| Playwright demo suite | Pass: 13/13, including the no-document-refresh regression and beneficiary CRUD. |
| Production build | Pass in isolated build workspace. |
| `npm audit` | Pass: 0 vulnerabilities. |
