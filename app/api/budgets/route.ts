import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { istMonthKey } from "@/lib/finance";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const createSchema = z.object({
  category: z.string().trim().min(2).max(60),
  limitPaise: z.number().int().positive().max(10_000_000_000),
}).strict();

const deleteSchema = z.object({ category: z.string().trim().min(2).max(60) }).strict();

function validOrigin(request: Request) {
  return isSameOriginRequest(request);
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 });
  try {
    if (!await consumePaymentRateLimit(user.id, 30, 60, "budget-write")) return NextResponse.json({ error: "Too many budget changes. Try again shortly." }, { status: 429 });
  } catch { return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }); }
  let input: unknown;
  try { input = await readJsonLimited(request, 4096); }
  catch (error) { return NextResponse.json({ error: "Invalid request body." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }); }
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Enter a category and a valid positive budget amount." }, { status: 400 });
  const prisma = getPrisma();
  if (!prisma) return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 });
  const month = istMonthKey(new Date());
  try {
    const budget = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`);
      const existing = await tx.budget.findFirst({ where: { userId: user.id, month, category: { equals: parsed.data.category, mode: "insensitive" } } });
      return existing
        ? tx.budget.update({ where: { id: existing.id }, data: { limitPaise: BigInt(parsed.data.limitPaise) } })
        : tx.budget.create({ data: { userId: user.id, category: parsed.data.category, month, limitPaise: BigInt(parsed.data.limitPaise) } });
    });
    return NextResponse.json({ budget: { category: budget.category, limitPaise: Number(budget.limitPaise), month } }, { status: 200 });
  } catch { return NextResponse.json({ error: "The budget could not be saved." }, { status: 503 }); }
}

export async function DELETE(request: Request) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 });
  try {
    if (!await consumePaymentRateLimit(user.id, 30, 60, "budget-write")) return NextResponse.json({ error: "Too many budget changes. Try again shortly." }, { status: 429 });
  } catch { return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }); }
  let input: unknown;
  try { input = await readJsonLimited(request, 4096); }
  catch (error) { return NextResponse.json({ error: "Invalid request body." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }); }
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "The budget category is invalid." }, { status: 400 });
  const prisma = getPrisma();
  if (!prisma) return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 });
  try {
    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`);
      return tx.budget.deleteMany({ where: { userId: user.id, category: { equals: parsed.data.category, mode: "insensitive" }, month: istMonthKey(new Date()) } });
    });
    if (result.count === 0) return NextResponse.json({ error: "Budget not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch { return NextResponse.json({ error: "The budget could not be deleted." }, { status: 503 }); }
}
