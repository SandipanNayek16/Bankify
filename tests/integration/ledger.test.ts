import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { getPrisma } from "@/lib/prisma";
import { initiateDemoPayment } from "@/lib/server/payments";
import { reconcileUserLedger } from "@/lib/server/reconciliation";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const databaseName = testDatabaseUrl ? new URL(testDatabaseUrl).pathname.slice(1).split("?")[0] : "";
if (testDatabaseUrl && !databaseName.toLowerCase().includes("test")) {
  throw new Error("TEST_DATABASE_URL must point to a database whose name contains 'test'.");
}
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

describe.skipIf(!testDatabaseUrl)("PostgreSQL simulated ledger integration", () => {
  const prisma = getPrisma();
  const suffix = randomUUID().replaceAll("-", "");
  const userId = `integration-${suffix}`;
  const bankId = `integration-${suffix}`;
  let sourceId = "";
  let destinationId = "";

  beforeAll(async () => {
    if (!prisma) throw new Error("Set TEST_DATABASE_URL to an isolated migrated PostgreSQL test database.");
    await prisma.bank.create({ data: { id: bankId, name: "Integration Fixture Bank", accent: "#176b58" } });
    await prisma.userProfile.create({ data: { id: userId, email: `${suffix}@test.invalid`, displayName: "Integration" } });
    const source = await prisma.bankAccount.create({ data: { userId, bankId, nickname: "Source", accountType: "Savings", maskedNumber: "1234", balancePaise: BigInt(100_000), isDemo: true } });
    const destination = await prisma.bankAccount.create({ data: { userId, bankId, nickname: "Destination", accountType: "Savings", maskedNumber: "5678", balancePaise: BigInt(0), isDemo: true } });
    sourceId = source.id;
    destinationId = destination.id;
    await prisma.ledgerTransaction.create({ data: {
      userId, reference: `OPEN-${suffix}`, idempotencyKey: `opening-${suffix}`, status: "Successful", mode: "Own transfer", category: "Opening balance", description: "Test fixture opening balance",
      entries: { create: [{ accountId: sourceId, amountPaise: BigInt(100_000) }, { accountId: null, amountPaise: BigInt(-100_000), counterparty: "test fixture" }] },
    } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.paymentRequest.deleteMany({ where: { userId } });
    await prisma.ledgerTransaction.deleteMany({ where: { userId } });
    await prisma.bankAccount.deleteMany({ where: { userId } });
    await prisma.userProfile.deleteMany({ where: { id: userId } });
    await prisma.bank.deleteMany({ where: { id: bankId } });
    await prisma.$disconnect();
  });

  it("persists a balanced UPI payment and replays it idempotently", async () => {
    const idempotencyKey = randomUUID();
    const payment = { userId, sourceAccountId: sourceId, amountPaise: 12_500, mode: "UPI" as const, recipient: "shop@demo", upiId: "shop@demo", idempotencyKey };
    const first = await initiateDemoPayment(payment);
    const replay = await initiateDemoPayment(payment);
    expect(first.transaction.id).toBe(replay.transaction.id);
    expect(replay.replayed).toBe(true);
    const entries = await prisma!.ledgerEntry.findMany({ where: { transactionId: first.transaction.id } });
    expect(entries.reduce((total, entry) => total + entry.amountPaise, BigInt(0))).toBe(BigInt(0));
    expect(await prisma!.bankAccount.findUniqueOrThrow({ where: { id: sourceId } }).then((account) => account.balancePaise)).toBe(BigInt(87_500));
  });

  it("rejects insufficient funds without changing the balance", async () => {
    await expect(initiateDemoPayment({ userId, sourceAccountId: sourceId, amountPaise: 999_999, mode: "UPI", recipient: "shop@demo", upiId: "shop@demo", idempotencyKey: randomUUID() })).rejects.toThrow("INSUFFICIENT_BALANCE");
    expect(await prisma!.bankAccount.findUniqueOrThrow({ where: { id: sourceId } }).then((account) => account.balancePaise)).toBe(BigInt(87_500));
  });

  it("serializes concurrent debits and never overdraws", async () => {
    const results = await Promise.allSettled([1, 2].map(() => initiateDemoPayment({ userId, sourceAccountId: sourceId, destinationAccountId: destinationId, amountPaise: 60_000, mode: "Own transfer", recipient: "Own account", idempotencyKey: randomUUID() })));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await prisma!.bankAccount.findUniqueOrThrow({ where: { id: sourceId } }).then((account) => account.balancePaise)).toBe(BigInt(27_500));
  });

  it("reconciles account balances to ledger entries", async () => {
    const result = await reconcileUserLedger(userId);
    expect(result.reconciled).toBe(true);
    expect(result.differences).toEqual([]);
  });
});
