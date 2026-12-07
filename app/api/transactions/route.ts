import { NextResponse } from "next/server";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";
import type { DemoTransaction } from "@/lib/demo-bank";
import { transactionQuerySchema } from "@/lib/validation/transaction-query";

function safeAmount(amount: bigint) {
  const value = Number(amount);
  if (!Number.isSafeInteger(value)) throw new Error("AMOUNT_OUT_OF_RANGE");
  return value;
}

export async function GET(request: Request) {
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 });
  const params = Object.fromEntries(new URL(request.url).searchParams.entries());
  const parsed = transactionQuerySchema.safeParse(params);
  if (!parsed.success) return NextResponse.json({ error: "Transaction filters are invalid." }, { status: 400 });
  const filter = parsed.data;
  const prisma = getPrisma();
  if (!prisma) return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 });
  try {
    if (!await consumePaymentRateLimit(user.id, 60, 60, "transactions-read")) return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
    const createdAt = {
      ...(filter.dateFrom ? { gte: new Date(`${filter.dateFrom}T00:00:00+05:30`) } : {}),
      ...(filter.dateTo ? { lte: new Date(`${filter.dateTo}T23:59:59.999+05:30`) } : {}),
    };
    const where = {
      userId: user.id,
      ...(filter.status === "all" ? {} : { status: filter.status }),
      ...(filter.mode === "all" ? {} : { mode: filter.mode }),
      ...(Object.keys(createdAt).length ? { createdAt } : {}),
      ...(filter.search ? { OR: [
        { description: { contains: filter.search, mode: "insensitive" as const } },
        { category: { contains: filter.search, mode: "insensitive" as const } },
        { reference: { contains: filter.search, mode: "insensitive" as const } },
        { mode: { contains: filter.search, mode: "insensitive" as const } },
      ] } : {}),
      ...(filter.accountId ? { entries: { some: { accountId: filter.accountId, account: { userId: user.id } } } } : {}),
      ...(filter.direction === "in" ? { entries: { some: { amountPaise: { gt: BigInt(0) }, ...(filter.accountId ? { accountId: filter.accountId, account: { userId: user.id } } : {}) } } } : {}),
      ...(filter.direction === "out" ? { entries: { some: { amountPaise: { lt: BigInt(0) }, ...(filter.accountId ? { accountId: filter.accountId, account: { userId: user.id } } : {}) } } } : {}),
    };
    const [total, transactions] = await Promise.all([
      prisma.ledgerTransaction.count({ where }),
      prisma.ledgerTransaction.findMany({
        where,
        include: { entries: { where: { accountId: { not: null }, account: { userId: user.id }, ...(filter.accountId ? { accountId: filter.accountId } : {}) }, orderBy: { createdAt: "asc" } } },
        orderBy: { createdAt: filter.sort === "oldest" ? "asc" : "desc" },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
    ]);
    const rows = transactions.flatMap((transaction) => transaction.entries.map((entry) => ({
      id: `${transaction.id}-${entry.accountId}`,
      accountId: entry.accountId!,
      merchant: transaction.description,
      category: transaction.category,
      mode: transaction.mode,
      amountPaise: safeAmount(entry.amountPaise),
      status: transaction.status as DemoTransaction["status"],
      createdAt: transaction.createdAt.toISOString(),
      reference: transaction.reference,
      ...(transaction.remarks ? { note: transaction.remarks } : {}),
    })));
    return NextResponse.json({ rows, page: filter.page, pageSize: filter.pageSize, total, pageCount: Math.ceil(total / filter.pageSize) }, { headers: { "Cache-Control": "no-store, private" } });
  } catch {
    return NextResponse.json({ error: "Transactions could not be loaded." }, { status: 503 });
  }
}
