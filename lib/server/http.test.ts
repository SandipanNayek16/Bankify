import { describe, expect, it } from "vitest";

import { isSameOriginRequest } from "@/lib/server/http";

describe("isSameOriginRequest", () => {
  it("accepts an exact request authority", () => {
    const request = new Request("http://bankify.local/api/payments", {
      headers: { origin: "http://bankify.local", host: "bankify.local" },
    });

    expect(isSameOriginRequest(request)).toBe(true);
  });

  it("uses the incoming host when Next normalizes the request URL", () => {
    const request = new Request("http://localhost:3000/api/payments", {
      headers: {
        origin: "http://127.0.0.1:3000",
        host: "127.0.0.1:3000",
        "x-forwarded-host": "127.0.0.1:3000",
        "x-forwarded-proto": "http",
      },
    });

    expect(isSameOriginRequest(request)).toBe(true);
  });

  it("uses the forwarded protocol for HTTPS deployments behind a proxy", () => {
    const request = new Request("http://internal:3000/api/payments", {
      headers: {
        origin: "https://bankify.example",
        host: "bankify.example",
        "x-forwarded-proto": "https",
      },
    });

    expect(isSameOriginRequest(request)).toBe(true);
  });

  it("rejects missing, malformed, and cross-origin headers", () => {
    expect(isSameOriginRequest(new Request("http://bankify.local/api/payments"))).toBe(false);
    expect(isSameOriginRequest(new Request("http://bankify.local/api/payments", {
      headers: { origin: "not an origin", host: "bankify.local" },
    }))).toBe(false);
    expect(isSameOriginRequest(new Request("http://bankify.local/api/payments", {
      headers: { origin: "https://attacker.example", host: "bankify.local" },
    }))).toBe(false);
    expect(isSameOriginRequest(new Request("http://bankify.local/api/payments", {
      headers: { origin: "https://attacker.example", host: "bankify.local", "x-forwarded-host": "attacker.example" },
    }))).toBe(false);
  });
});
