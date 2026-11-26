import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { PostgresMockBankingProvider, UnavailableProductionBankingProvider } from "@/lib/server/banking-provider";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const accountSchema = z.object({ bankId: z.string().min(1).max(32), accountType: z.enum(["Savings", "Salary", "Current", "Joint"]) });
const deleteSchema = z.object({ accountId: z.string().min(1).max(64) });

function validOrigin(request: Request) {
  return isSameOriginRequest(request);
}

function provider() {
  const configured = process.env.BANKING_PROVIDER ?? "mock";
  if (configured === "mock") return new PostgresMockBankingProvider();
  if (configured === "production") return new UnavailableProductionBankingProvider();
  throw new Error("BANKING_PROVIDER_UNSUPPORTED");
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  try { if (!await consumePaymentRateLimit(user.id, 12, 60, "account-connect")) return NextResponse.json({ error: "Too many account changes. Try again shortly." }, { status: 429 }); }
  catch { return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }); }
  let body: unknown;
  try { body = await readJsonLimited(request, 4096); } catch (error) { return NextResponse.json({ error: "Invalid or oversized request." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }); }
  const parsed = accountSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Bank account details are invalid." }, { status: 400 });
  try {
    const account = await provider().connectBank(user.id, parsed.data.bankId, parsed.data.accountType);
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "BANKING_FAILED";
    const [status, text] = message === "DATABASE_UNAVAILABLE" ? [503, "PostgreSQL is not configured."] : message === "BANK_NOT_FOUND" ? [404, "Bank not found."] : message === "PRODUCTION_BANKING_UNAVAILABLE" ? [503, "Production bank linking is disabled."] : [503, "Could not link this simulated bank account."];
    return NextResponse.json({ error: text }, { status });
  }
}

export async function DELETE(request: Request) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  let body: unknown;
  try { body = await readJsonLimited(request, 4096); } catch (error) { return NextResponse.json({ error: "Invalid or oversized request." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }); }
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Account identifier is invalid." }, { status: 400 });
  try {
    await provider().disconnectBank(user.id, parsed.data.accountId);
    return NextResponse.json({ disconnected: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "BANKING_FAILED";
    const [status, text] = message === "DATABASE_UNAVAILABLE" ? [503, "PostgreSQL is not configured."] : message === "ACCOUNT_NOT_FOUND" ? [404, "Account not found."] : message === "LAST_ACCOUNT" ? [409, "At least one account must remain linked."] : message === "ACCOUNT_HAS_ACTIVITY" ? [409, "Accounts with balances or ledger history cannot be disconnected."] : [503, "Could not disconnect this simulated bank account."];
    return NextResponse.json({ error: text }, { status });
  }
}
