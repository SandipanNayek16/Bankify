import { describe, expect, it } from "vitest";
import { csvCell, calculateFD, calculateRD, calculateSIP, isCurrentIstMonth, isInternalTransfer, istMonthKey, previousIstMonthKey } from "@/lib/finance";
import { createDemoState, parseDemoState } from "@/lib/demo-bank";

describe("Indian finance utilities", () => {
  it("returns contributions at zero SIP interest", () => {
    expect(calculateSIP(5_000, 0, 10)).toBe(600_000);
  });

  it("uses different cash flows for fixed and recurring deposits", () => {
    const fd = calculateFD(120_000, 8, 1);
    const rd = calculateRD(10_000, 8, 1);
    expect(fd).toBeGreaterThan(120_000);
    expect(rd).toBeGreaterThan(120_000);
    expect(fd).not.toBe(rd);
    expect(calculateRD(10_000, 0, 1)).toBe(120_000);
  });

  it("uses the Indian calendar month at the UTC month boundary", () => {
    expect(isCurrentIstMonth("2026-10-31T20:00:00.000Z", new Date("2026-11-01T01:00:00+05:30"))).toBe(true);
  });

  it("derives the previous month using the IST calendar including year boundaries", () => {
    const date = new Date("2026-01-01T02:00:00.000Z");
    expect(istMonthKey(date)).toBe("2026-01");
    expect(previousIstMonthKey(date)).toBe("2025-12");
  });

  it("marks formula-like CSV values as text and quotes content", () => {
    expect(csvCell("=HYPERLINK(\"https://example.test\")")).toBe("\"'=HYPERLINK(\"\"https://example.test\"\")\"");
    expect(csvCell("normal, text")).toBe("\"normal, text\"");
    expect(csvCell(-12.34)).toBe("\"-12.34\"");
  });

  it("identifies own account transfers for analytics exclusion", () => {
    expect(isInternalTransfer({ mode: "Own transfer", category: "Transfer" } as never)).toBe(true);
    expect(isInternalTransfer({ mode: "UPI", category: "Transfer" } as never)).toBe(false);
  });

  it("restores only structurally valid demo data", () => {
    const state = createDemoState();
    expect(parseDemoState(JSON.stringify(state))?.accounts).toHaveLength(state.accounts.length);
    state.accounts[0]!.balancePaise = -1;
    expect(parseDemoState(JSON.stringify(state))).toBeNull();
  });
});
