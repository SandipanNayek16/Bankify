import { describe, expect, it } from "vitest";
import { createDemoQrPayload, parseDemoQrPayload } from "@/lib/demo-qr";

describe("demo QR payloads", () => {
  it("round trips only a local simulated UPI intent", () => {
    const payload = createDemoQrPayload({ upiId: "Food@bank", recipient: "Local Cafe", amountPaise: 12_500 });
    expect(parseDemoQrPayload(payload)).toEqual({ upiId: "food@bank", recipient: "Local Cafe", amountPaise: 12_500 });
  });

  it("rejects external payment links and malformed payloads", () => {
    expect(parseDemoQrPayload("upi://pay?pa=merchant@bank&am=10")).toBeNull();
    expect(parseDemoQrPayload("BANKIFY-DEMO-QR:1:%7B%22upiId%22%3A%22a%40bank%22%7D")).toBeNull();
  });

  it("rejects out of range amounts", () => {
    expect(() => createDemoQrPayload({ upiId: "shop@bank", recipient: "Shop", amountPaise: 0 })).toThrow();
  });
});
