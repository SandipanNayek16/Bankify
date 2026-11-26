import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const goalFields = {
  name: z.string().trim().min(2).max(60),
  targetPaise: z.number().int().positive().max(10_000_000_000),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
};
const createSchema = z.object(goalFields).strict();
const updateSchema = z.object({ id: z.string().min(1).max(64), ...goalFields }).strict();
const deleteSchema = z.object({ id: z.string().min(1).max(64) }).strict();

function validOrigin(request: Request) { return isSameOriginRequest(request); }
function parseDate(value?: string) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : false;
}
function safePaise(value: bigint) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error("FINANCIAL_AMOUNT_OUT_OF_RANGE");
  return number;
}

async function authorize(request: Request) {
  if (!validOrigin(request)) return { response: NextResponse.json({ error: "Invalid origin." }, { status: 403 }) };
  const user = await requireVerifiedUser();
  if (!user) return { response: NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 }) };
  try {
    if (!await consumePaymentRateLimit(user.id, 20, 60, "savings-goal-write")) return { response: NextResponse.json({ error: "Too many goal changes. Try again shortly." }, { status: 429 }) };
  } catch { return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) }; }
  const prisma = getPrisma();
  if (!prisma) return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) };
  return { user, prisma };
}

async function readBody(request: Request) {
  try { return { value: await readJsonLimited(request, 4096) }; }
  catch (error) { return { response: NextResponse.json({ error: "Invalid or oversized request body." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }) }; }
}

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = createSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Goal details are invalid." }, { status: 400 });
  const targetDate = parseDate(parsed.data.targetDate);
  if (targetDate === false) return NextResponse.json({ error: "Target date is not a valid calendar date." }, { status: 400 });
  try {
    const goal = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      return tx.savingsGoal.create({ data: { userId: auth.user.id, name: parsed.data.name, targetPaise: BigInt(parsed.data.targetPaise), targetDate } });
    });
    return NextResponse.json({ goal: { id: goal.id, name: goal.name, targetPaise: safePaise(goal.targetPaise), savedPaise: 0, targetDate: goal.targetDate?.toISOString().slice(0, 10) ?? undefined } }, { status: 201 });
  } catch { return NextResponse.json({ error: "The savings goal could not be created." }, { status: 503 }); }
}

export async function PATCH(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = updateSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Goal details are invalid." }, { status: 400 });
  const targetDate = parseDate(parsed.data.targetDate);
  if (targetDate === false) return NextResponse.json({ error: "Target date is not a valid calendar date." }, { status: 400 });
  try {
    const goal = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      const owned = await tx.savingsGoal.findFirst({ where: { id: parsed.data.id, userId: auth.user.id } });
      if (!owned) throw new Error("GOAL_NOT_FOUND");
      if (BigInt(parsed.data.targetPaise) < owned.savedPaise) throw new Error("GOAL_BELOW_SAVED");
      return tx.savingsGoal.update({ where: { id: owned.id }, data: { name: parsed.data.name, targetPaise: BigInt(parsed.data.targetPaise), targetDate } });
    });
    return NextResponse.json({ goal: { id: goal.id, name: goal.name, targetPaise: safePaise(goal.targetPaise), savedPaise: safePaise(goal.savedPaise), targetDate: goal.targetDate?.toISOString().slice(0, 10) ?? undefined } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "GOAL_NOT_FOUND") return NextResponse.json({ error: "Savings goal not found." }, { status: 404 });
    if (message === "GOAL_BELOW_SAVED") return NextResponse.json({ error: "The goal target cannot be lower than the amount already saved." }, { status: 409 });
    return NextResponse.json({ error: "The savings goal could not be updated." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = deleteSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Goal identifier is invalid." }, { status: 400 });
  try {
    const deleted = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      const goal = await tx.savingsGoal.findFirst({ where: { id: parsed.data.id, userId: auth.user.id } });
      if (!goal) throw new Error("GOAL_NOT_FOUND");
      if (goal.savedPaise !== BigInt(0)) throw new Error("GOAL_HAS_SAVINGS");
      await tx.savingsGoal.delete({ where: { id: goal.id } });
      return goal.id;
    });
    return NextResponse.json({ deleted: true, id: deleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "GOAL_NOT_FOUND") return NextResponse.json({ error: "Savings goal not found." }, { status: 404 });
    if (message === "GOAL_HAS_SAVINGS") return NextResponse.json({ error: "A goal with contributions cannot be deleted. Withdraw the simulated savings first." }, { status: 409 });
    return NextResponse.json({ error: "The savings goal could not be deleted." }, { status: 503 });
  }
}
