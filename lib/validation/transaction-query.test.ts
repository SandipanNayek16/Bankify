import { describe, expect, it } from "vitest";
import { transactionQuerySchema } from "@/lib/validation/transaction-query";

describe("transaction query validation", () => {
  it("applies bounded pagination defaults", () => {
    expect(transactionQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20, direction: "all", sort: "newest" });
  });

  it("rejects invalid dates, reversed ranges, and oversized pages", () => {
    expect(transactionQuerySchema.safeParse({ dateFrom: "2026-02-30" }).success).toBe(false);
    expect(transactionQuerySchema.safeParse({ dateFrom: "2026-02-10", dateTo: "2026-02-09" }).success).toBe(false);
    expect(transactionQuerySchema.safeParse({ pageSize: "1000" }).success).toBe(false);
  });

  it("rejects unsupported modes and extra query parameters", () => {
    expect(transactionQuerySchema.safeParse({ mode: "wire" }).success).toBe(false);
    expect(transactionQuerySchema.safeParse({ userId: "other-user" }).success).toBe(false);
  });
});
