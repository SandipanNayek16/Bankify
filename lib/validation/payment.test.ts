import { describe, expect, it } from "vitest";
import { paymentRequestSchema } from "@/lib/validation/payment";
import { validateIFSC, validateUPI } from "@/lib/demo-bank";

const base = {
  idempotencyKey: "345d52aa-c333-4c1d-a879-c9c96ad9d016",
  sourceAccountId: "account-a",
  amountPaise: 12_500,
  recipient: "Riya",
};

describe("server payment request schemas", () => {
  it("accepts UPI without empty bank transfer fields", () => {
    expect(paymentRequestSchema.safeParse({ ...base, mode: "UPI", upiId: "riya@demo" }).success).toBe(true);
  });

  it("rejects blank optional-looking bank transfer fields", () => {
    expect(paymentRequestSchema.safeParse({ ...base, mode: "UPI", upiId: "riya@demo", accountNumber: "", ifsc: "" }).success).toBe(false);
  });

  it.each(["IMPS", "NEFT", "RTGS"])("requires valid account details for %s", (mode) => {
    const valid = { ...base, mode, accountNumber: "123456789012", ifsc: "HDFC0123456" };
    expect(paymentRequestSchema.safeParse(valid).success).toBe(true);
    expect(paymentRequestSchema.safeParse({ ...valid, ifsc: "" }).success).toBe(false);
  });

  it("requires a distinct destination for an own transfer", () => {
    expect(paymentRequestSchema.safeParse({ ...base, mode: "Own transfer", destinationAccountId: "account-b" }).success).toBe(true);
    expect(paymentRequestSchema.safeParse({ ...base, mode: "Own transfer", destinationAccountId: "" }).success).toBe(false);
  });

  it("requires a bill category and a positive integer amount", () => {
    expect(paymentRequestSchema.safeParse({ ...base, mode: "Bill pay", category: "Utilities" }).success).toBe(true);
    expect(paymentRequestSchema.safeParse({ ...base, mode: "Bill pay", category: "Utilities", amountPaise: 0 }).success).toBe(false);
    expect(paymentRequestSchema.safeParse({ ...base, mode: "Bill pay", category: "" }).success).toBe(false);
  });

  it("supports optional remarks and caps their length", () => {
    expect(paymentRequestSchema.safeParse({ ...base, mode: "UPI", upiId: "riya@demo", remarks: "Lunch" }).success).toBe(true);
    expect(paymentRequestSchema.safeParse({ ...base, mode: "UPI", upiId: "riya@demo", remarks: "x".repeat(81) }).success).toBe(false);
  });

  it("rejects invalid UPI and IFSC recipient identifiers", () => {
    expect(validateUPI("shop@demo")).toBe(true);
    expect(validateUPI("not-an-upi")).toBe(false);
    expect(validateIFSC("HDFC0123456")).toBe(true);
    expect(validateIFSC("BADIFSC")).toBe(false);
  });
});
