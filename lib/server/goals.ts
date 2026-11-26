import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/prisma";

export async function contributeToDemoGoal(input: { userId: string; goalId: string; sourceAccountId: string; amountPaise: number; idempotencyKey: string }) {
  const prisma = getPrisma();
  if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
  const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const amount = BigInt(input.amountPaise);
  const execute = () => prisma.$transaction(async (tx) => {
    await tx.$queryRaw<{ locked: number }[]>(Prisma.sql`
      WITH acquired AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${input.userId}, 0))
      )
      SELECT 1::int AS locked FROM acquired
    `);
    const existing = await tx.ledgerTransaction.findUnique({ where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } }, include: { entries: true } });
    if (existing) {
      const request = await tx.paymentRequest.findUnique({ where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } } });
      if (request?.payloadHash !== digest) throw new Error("IDEMPOTENCY_CONFLICT");
      return existing;
    }
    const [goal, account] = await Promise.all([
      tx.savingsGoal.findFirst({ where: { id: input.goalId, userId: input.userId } }),
      tx.bankAccount.findFirst({ where: { id: input.sourceAccountId, userId: input.userId } }),
    ]);
    if (!goal) throw new Error("GOAL_NOT_FOUND");
    if (!account) throw new Error("SOURCE_NOT_FOUND");
    if (goal.targetPaise - goal.savedPaise < amount) throw new Error("GOAL_TARGET_REACHED");
    await tx.paymentRequest.create({ data: { userId: input.userId, idempotencyKey: input.idempotencyKey, payloadHash: digest, status: "PROCESSING" } });
    const debited = await tx.bankAccount.updateMany({ where: { id: account.id, userId: input.userId, balancePaise: { gte: amount } }, data: { balancePaise: { decrement: amount } } });
    const goalUpdated = await tx.savingsGoal.updateMany({ where: { id: goal.id, userId: input.userId, savedPaise: { lte: goal.targetPaise - amount } }, data: { savedPaise: { increment: amount } } });
    if (debited.count !== 1) throw new Error("INSUFFICIENT_BALANCE");
    if (goalUpdated.count !== 1) throw new Error("GOAL_TARGET_REACHED");
    const transaction = await tx.ledgerTransaction.create({
      data: {
        userId: input.userId, reference: `BNK${Date.now().toString(36).toUpperCase()}${randomUUID().slice(0, 8).toUpperCase()}`,
        idempotencyKey: input.idempotencyKey, status: "Successful", mode: "Own transfer", category: "Internal transfer", description: `Contribution to ${goal.name}`,
        entries: { create: [{ accountId: account.id, amountPaise: -amount }, { accountId: null, amountPaise: amount, counterparty: `savings-goal:${goal.id}` }] },
      }, include: { entries: true },
    });
    await tx.paymentRequest.update({ where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } }, data: { status: "SUCCESSFUL", transactionId: transaction.id } });
    await tx.notification.create({ data: { userId: input.userId, title: "Savings goal updated", body: `Your simulated contribution to ${goal.name} was recorded. No real money moved.` } });
    await tx.auditLog.create({ data: { userId: input.userId, action: "DEMO_SAVINGS_CONTRIBUTION", resource: goal.id, metadata: { amountPaise: input.amountPaise } } });
    return transaction;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await execute(); }
    catch (error) {
      const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "";
      if (code === "P2002" || code === "P2034") {
        const existing = await prisma.ledgerTransaction.findUnique({ where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } }, include: { entries: true } });
        if (existing) {
          const request = await prisma.paymentRequest.findUnique({ where: { userId_idempotencyKey: { userId: input.userId, idempotencyKey: input.idempotencyKey } } });
          if (request?.payloadHash !== digest) throw new Error("IDEMPOTENCY_CONFLICT");
          return existing;
        }
        if (attempt < 2) continue;
      }
      throw error;
    }
  }
  throw new Error("CONTRIBUTION_RETRY_EXHAUSTED");
}
