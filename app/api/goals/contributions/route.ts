import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";
import { contributeToDemoGoal } from "@/lib/server/goals";

const schema = z.object({ idempotencyKey: z.string().uuid(), goalId: z.string().min(1).max(64), sourceAccountId: z.string().min(1).max(64), amountPaise: z.number().int().positive().max(10_000_000) });

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  try { if (!await consumePaymentRateLimit(user.id, 20, 60, "savings-contribution")) return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 }); }
  catch { return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }); }
  let body: unknown;
  try { body = await readJsonLimited(request, 4096); } catch (error) { return NextResponse.json({ error: "Invalid or oversized request." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Contribution details are invalid." }, { status: 400 });
  try {
    const transaction = await contributeToDemoGoal({ ...parsed.data, userId: user.id });
    return NextResponse.json({ reference: transaction.reference, status: transaction.status }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "CONTRIBUTION_FAILED";
    const mapping: Record<string, [number, string]> = {
      DATABASE_UNAVAILABLE: [503, "PostgreSQL is not configured."], GOAL_NOT_FOUND: [404, "Savings goal not found."], SOURCE_NOT_FOUND: [404, "Source account not found."],
      INSUFFICIENT_BALANCE: [409, "Insufficient balance."], GOAL_TARGET_REACHED: [409, "The contribution is larger than the goal's remaining amount."], IDEMPOTENCY_CONFLICT: [409, "This idempotency key was used with different details."],
    };
    const [status, text] = mapping[message] ?? [409, "Contribution could not be completed."];
    return NextResponse.json({ error: text }, { status });
  }
}
