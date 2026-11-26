import { randomUUID, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const schema = z.object({ idempotencyKey: z.string().uuid() }).strict();

export async function POST(request: Request, context: { params: Promise<{ transactionId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 });
  try { if (!await consumePaymentRateLimit(user.id, 5, 60, "payment-reversal")) return NextResponse.json({ error: "Too many reversal requests." }, { status: 429 }); }
  catch { return NextResponse.json({ error: "PostgreSQL is unavailable." }, { status: 503 }); }
  let body: unknown;
  try { body = await readJsonLimited(request, 2048); }
  catch { return NextResponse.json({ error: "Invalid or oversized request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Reversal request is invalid." }, { status: 400 });
  const { transactionId } = await context.params;
  const prisma = getPrisma();
  if (!prisma) return NextResponse.json({ error: "PostgreSQL is unavailable." }, { status: 503 });
  const payloadHash = createHash("sha256").update(JSON.stringify({ transactionId })).digest("hex");
  try {
    const reversal = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`);
      const existing = await tx.ledgerTransaction.findUnique({ where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: parsed.data.idempotencyKey } } });
      if (existing) {
        const requestRow = await tx.paymentRequest.findUnique({ where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: parsed.data.idempotencyKey } } });
        if (requestRow?.payloadHash !== payloadHash) throw new Error("IDEMPOTENCY_CONFLICT");
        return existing;
      }
      const original = await tx.ledgerTransaction.findFirst({ where: { id: transactionId, userId: user.id }, include: { entries: true } });
      if (!original) throw new Error("TRANSACTION_NOT_FOUND");
      const paymentRequest = await tx.paymentRequest.findFirst({ where: { userId: user.id, transactionId: original.id } });
      if (!paymentRequest) throw new Error("TRANSACTION_NOT_REVERSIBLE");
      if (original.status !== "Successful" || original.entries.length < 2) throw new Error("TRANSACTION_NOT_REVERSIBLE");
      await tx.paymentRequest.create({ data: { userId: user.id, idempotencyKey: parsed.data.idempotencyKey, payloadHash, status: "PROCESSING" } });
      for (const entry of original.entries) {
        if (!entry.accountId || entry.amountPaise <= BigInt(0)) continue;
        const debit = await tx.bankAccount.updateMany({ where: { id: entry.accountId, userId: user.id, balancePaise: { gte: entry.amountPaise } }, data: { balancePaise: { decrement: entry.amountPaise } } });
        if (debit.count !== 1) throw new Error("REVERSAL_BALANCE_CONFLICT");
      }
      for (const entry of original.entries) {
        if (!entry.accountId || entry.amountPaise >= BigInt(0)) continue;
        await tx.bankAccount.updateMany({ where: { id: entry.accountId, userId: user.id }, data: { balancePaise: { increment: -entry.amountPaise } } });
      }
      await tx.ledgerTransaction.update({ where: { id: original.id }, data: { status: "Reversed" } });
      const created = await tx.ledgerTransaction.create({ data: {
        userId: user.id, reference: `REV-${randomUUID()}`, idempotencyKey: parsed.data.idempotencyKey,
        status: "Successful", mode: original.mode, category: "Reversal", description: `Reversal of ${original.reference}`,
        entries: { create: original.entries.map((entry) => ({ accountId: entry.accountId, amountPaise: -entry.amountPaise, counterparty: entry.counterparty })) },
      } });
      await tx.paymentRequest.update({ where: { id: paymentRequest.id }, data: { status: "REVERSED" } });
      await tx.paymentRequest.update({ where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: parsed.data.idempotencyKey } }, data: { status: "REVERSED", transactionId: created.id } });
      await tx.auditLog.create({ data: { userId: user.id, action: "DEMO_PAYMENT_REVERSED", resource: original.id, metadata: { reference: created.reference } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ transaction: { id: reversal.id, reference: reversal.reference, status: reversal.status } }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "REVERSAL_FAILED";
    const mapping: Record<string, [number, string]> = {
      TRANSACTION_NOT_FOUND: [404, "Transaction not found."], TRANSACTION_NOT_REVERSIBLE: [409, "This transaction cannot be reversed."],
      REVERSAL_BALANCE_CONFLICT: [409, "The destination no longer has sufficient balance for a safe reversal."], IDEMPOTENCY_CONFLICT: [409, "Idempotency key was used for a different reversal."],
    };
    const [status, errorMessage] = mapping[code] ?? [409, "Reversal could not be completed."];
    return NextResponse.json({ error: errorMessage }, { status });
  }
}
