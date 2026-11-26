import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/prisma";

export type LedgerPayment = {
  idempotencyKey: string;
  userId: string;
  sourceAccountId: string;
  destinationAccountId?: string;
  amountPaise: number;
  mode: "UPI" | "IMPS" | "NEFT" | "RTGS" | "Own transfer" | "QR payment" | "Bill pay";
  recipient: string;
  category?: string;
  remarks?: string;
  upiId?: string;
  accountNumber?: string;
  ifsc?: string;
};

export async function initiateDemoPayment(request: LedgerPayment) {
  const prisma = getPrisma();
  if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
  const digest = createHash("sha256").update(JSON.stringify(request)).digest("hex");
  const amount = BigInt(request.amountPaise);
  const execute = () => prisma.$transaction(async (tx) => {
    await tx.$queryRaw<{ locked: number }[]>(Prisma.sql`
      WITH acquired AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${request.userId}, 0))
      )
      SELECT 1::int AS locked FROM acquired
    `);
    const existing = await tx.ledgerTransaction.findUnique({
      where: { userId_idempotencyKey: { userId: request.userId, idempotencyKey: request.idempotencyKey } },
      include: { entries: true },
    });
    if (existing) {
      const payment = await tx.paymentRequest.findUnique({ where: { userId_idempotencyKey: { userId: request.userId, idempotencyKey: request.idempotencyKey } } });
      if (payment?.payloadHash !== digest) throw new Error("IDEMPOTENCY_CONFLICT");
      return { transaction: existing, replayed: true };
    }

    const source = await tx.bankAccount.findFirst({ where: { id: request.sourceAccountId, userId: request.userId } });
    if (!source) throw new Error("SOURCE_NOT_FOUND");
    const ownTransfer = request.mode === "Own transfer";
    const destination = ownTransfer
      ? await tx.bankAccount.findFirst({ where: { id: request.destinationAccountId, userId: request.userId } })
      : null;
    if (ownTransfer && (!destination || destination.id === source.id)) throw new Error("DESTINATION_NOT_FOUND");

    await tx.paymentRequest.create({ data: { userId: request.userId, idempotencyKey: request.idempotencyKey, payloadHash: digest, status: "PROCESSING" } });
    const debited = await tx.bankAccount.updateMany({
      where: { id: source.id, userId: request.userId, balancePaise: { gte: amount } },
      data: { balancePaise: { decrement: amount } },
    });
    if (debited.count !== 1) throw new Error("INSUFFICIENT_BALANCE");
    if (destination) await tx.bankAccount.update({ where: { id: destination.id }, data: { balancePaise: { increment: amount } } });

    const reference = `BNK${Date.now().toString(36).toUpperCase()}${randomUUID().slice(0, 8).toUpperCase()}`;
    const transaction = await tx.ledgerTransaction.create({
      data: {
        userId: request.userId, reference, idempotencyKey: request.idempotencyKey,
        status: "Successful", mode: request.mode, category: request.mode === "Own transfer" ? "Internal transfer" : request.category ?? "Transfer", description: request.recipient, remarks: request.remarks,
        entries: { create: [
          { accountId: source.id, amountPaise: -amount },
          ...(destination ? [{ accountId: destination.id, amountPaise: amount }] : [{ accountId: null, amountPaise: amount, counterparty: request.recipient }]),
        ] },
      }, include: { entries: true },
    });
    await tx.paymentRequest.update({ where: { userId_idempotencyKey: { userId: request.userId, idempotencyKey: request.idempotencyKey } }, data: { status: "SUCCESSFUL", transactionId: transaction.id } });
    await tx.notification.create({ data: { userId: request.userId, title: "Simulated payment successful", body: `${request.mode} payment to ${request.recipient} was recorded. Reference ${reference}. No real money moved.` } });
    await tx.auditLog.create({ data: { userId: request.userId, action: "DEMO_PAYMENT_COMPLETED", resource: transaction.id, metadata: { mode: request.mode, amountPaise: request.amountPaise } } });
    return { transaction, replayed: false };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await execute(); }
    catch (error) {
      const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "";
      if (code === "P2002" || code === "P2034") {
        const existing = await prisma.ledgerTransaction.findUnique({ where: { userId_idempotencyKey: { userId: request.userId, idempotencyKey: request.idempotencyKey } }, include: { entries: true } });
        if (existing) {
          const payment = await prisma.paymentRequest.findUnique({ where: { userId_idempotencyKey: { userId: request.userId, idempotencyKey: request.idempotencyKey } } });
          if (payment?.payloadHash !== digest) throw new Error("IDEMPOTENCY_CONFLICT");
          return { transaction: existing, replayed: true };
        }
        if (attempt < 2) continue;
      }
      throw error;
    }
  }
  throw new Error("PAYMENT_RETRY_EXHAUSTED");
}
