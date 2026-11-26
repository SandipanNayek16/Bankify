import { NextResponse } from "next/server";
import { requireVerifiedUser } from "@/lib/auth";
import { PostgresMockPaymentProvider, UnavailableProductionPaymentProvider } from "@/lib/server/payment-provider";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { validateIFSC, validateUPI } from "@/lib/demo-bank";
import { paymentRequestSchema } from "@/lib/validation/payment";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required for server-backed payments." }, { status: 401 });
  try {
    if (!await consumePaymentRateLimit(user.id)) return NextResponse.json({ error: "Too many payment attempts. Try again shortly." }, { status: 429 });
  } catch {
    return NextResponse.json({ error: "PostgreSQL is not configured; server-backed payments are unavailable." }, { status: 503 });
  }
  let input: unknown;
  try { input = await readJsonLimited(request, 16_384); }
  catch (error) { return NextResponse.json({ error: error instanceof Error && error.message === "BODY_TOO_LARGE" ? "Request is too large" : "Invalid JSON request" }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }); }
  const parsed = paymentRequestSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Payment details are invalid", fields: parsed.error.flatten().fieldErrors }, { status: 400 });
  const data = parsed.data;
  if ((data.mode === "UPI" || data.mode === "QR payment") && !validateUPI(data.upiId)) return NextResponse.json({ error: "Enter a valid UPI ID" }, { status: 400 });
  if ("ifsc" in data && !validateIFSC(data.ifsc)) return NextResponse.json({ error: "Enter a valid account number and IFSC" }, { status: 400 });
  if (data.mode === "RTGS" && data.amountPaise < 20_000_000) return NextResponse.json({ error: "RTGS demo payments start at ₹2,00,000" }, { status: 400 });
  if (data.mode === "Own transfer" && !data.destinationAccountId) return NextResponse.json({ error: "Choose a linked destination account" }, { status: 400 });
  try {
    const paymentProvider = process.env.PAYMENT_PROVIDER ?? "mock";
    const provider = paymentProvider === "mock" ? new PostgresMockPaymentProvider()
      : paymentProvider === "production" ? new UnavailableProductionPaymentProvider()
        : (() => { throw new Error("PAYMENT_PROVIDER_UNSUPPORTED"); })();
      const result = await provider.initiatePayment({ ...data, recipient: data.recipient, userId: user.id });
    return NextResponse.json({ transaction: { id: result.transaction.id, reference: result.transaction.reference, status: result.transaction.status, mode: result.transaction.mode, description: result.transaction.description, createdAt: result.transaction.createdAt.toISOString() }, replayed: result.replayed }, { status: result.replayed ? 200 : 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "PAYMENT_FAILED";
    const errors: Record<string, [number, string]> = {
      DATABASE_UNAVAILABLE: [503, "PostgreSQL is not configured; server-backed payments are unavailable."],
      PRODUCTION_PAYMENT_PROVIDER_UNAVAILABLE: [503, "Production payment initiation is disabled."],
      PAYMENT_PROVIDER_UNSUPPORTED: [503, "The configured payment provider is unsupported; requests are disabled."],
      SOURCE_NOT_FOUND: [404, "Source account not found"], DESTINATION_NOT_FOUND: [404, "Destination account not found"],
      INSUFFICIENT_BALANCE: [409, "Insufficient balance"], IDEMPOTENCY_CONFLICT: [409, "Idempotency key was already used for different payment details"],
    };
    const [status, errorMessage] = errors[message] ?? [409, "Payment could not be completed; no successful payment was recorded."];
    return NextResponse.json({ error: errorMessage }, { status });
  }
}
