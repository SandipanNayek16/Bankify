# Deployment

## Vercel prerequisites

- Vercel project connected to this repository.
- Hosted PostgreSQL database reachable from the Vercel function region.
- Appwrite project with email/password auth and email verification enabled.
- Node.js 20.19+ / 22.12+ runtime.

## Environment

Configure `APP_URL`, `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, and `DATABASE_URL` in Vercel for the correct environment. Keep credentials server-only. Set `BANKING_PROVIDER=mock` and `PAYMENT_PROVIDER=mock`; selecting `production` currently returns unavailable. Reserved sandbox keys do not activate integrations.

## Database setup

Create the PostgreSQL database, then deploy migrations from a trusted CI/deployment runner:

```bash
npm ci
npm run db:migrate
npm run build
```

Do not run migration commands against the disposable test database unless its name contains `test`; the integration suite enforces that naming rule. Do not point test scripts at production.

## Appwrite setup

Set the endpoint and project ID. Enable email/password authentication and verification. Configure the application origin and email delivery in Appwrite. Set `APP_URL` to the deployed HTTPS origin so verification and recovery links use the correct host.

## Vercel deployment steps

1. Import the repository into Vercel.
2. Provision PostgreSQL and configure Appwrite in Project Settings → Environment Variables.
3. Add the environment values above to Preview and Production separately.
4. Run `npm run db:migrate` against the intended database before routing authenticated users to the deployment.
5. Deploy and verify demo navigation, verified sign-in, workspace load, and a simulated payment with test accounts.

Production payment initiation stays disabled. No claim of RBI approval or production banking readiness is made.
