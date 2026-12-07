import { validateUPI } from "@/lib/demo-bank";

const DEMO_QR_PREFIX = "BANKIFY-DEMO-QR:1:";

export type DemoQrPayment = {
  upiId: string;
  recipient: string;
  amountPaise?: number;
};

export function createDemoQrPayload(payment: DemoQrPayment) {
  if (!validateUPI(payment.upiId) || payment.recipient.trim().length < 2 || payment.recipient.length > 60) {
    throw new Error("Enter a recipient name and a valid UPI ID.");
  }
  if (payment.amountPaise !== undefined && (!Number.isSafeInteger(payment.amountPaise) || payment.amountPaise <= 0 || payment.amountPaise > 1_000_000_000)) {
    throw new Error("The QR amount is outside the supported demo range.");
  }
  return `${DEMO_QR_PREFIX}${encodeURIComponent(JSON.stringify({ ...payment, upiId: payment.upiId.trim().toLowerCase(), recipient: payment.recipient.trim() }))}`;
}

export function parseDemoQrPayload(payload: string): DemoQrPayment | null {
  if (payload.length > 2048 || !payload.startsWith(DEMO_QR_PREFIX)) return null;
  try {
    const value: unknown = JSON.parse(decodeURIComponent(payload.slice(DEMO_QR_PREFIX.length)));
    if (!value || typeof value !== "object") return null;
    const candidate = value as Record<string, unknown>;
    if (Object.keys(candidate).some((key) => !["upiId", "recipient", "amountPaise"].includes(key))) return null;
    if (typeof candidate.upiId !== "string" || !validateUPI(candidate.upiId)) return null;
    if (typeof candidate.recipient !== "string" || candidate.recipient.trim().length < 2 || candidate.recipient.length > 60) return null;
    if (candidate.amountPaise !== undefined && (!Number.isSafeInteger(candidate.amountPaise) || (candidate.amountPaise as number) <= 0 || (candidate.amountPaise as number) > 1_000_000_000)) return null;
    return {
      upiId: candidate.upiId.trim().toLowerCase(),
      recipient: candidate.recipient.trim(),
      ...(candidate.amountPaise === undefined ? {} : { amountPaise: candidate.amountPaise as number }),
    };
  } catch {
    return null;
  }
}
