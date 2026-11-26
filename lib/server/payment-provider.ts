import { initiateDemoPayment, type LedgerPayment } from "@/lib/server/payments";

export interface ServerPaymentProvider {
  readonly mode: "mock" | "production";
  initiatePayment(request: LedgerPayment): ReturnType<typeof initiateDemoPayment>;
}

/** Persists simulated payments through the transactional ledger; it never contacts a payment rail. */
export class PostgresMockPaymentProvider implements ServerPaymentProvider {
  readonly mode = "mock" as const;
  initiatePayment(request: LedgerPayment) {
    return initiateDemoPayment(request);
  }
}

/** Production payment initiation stays unavailable until an authorized, verified integration is implemented. */
export class UnavailableProductionPaymentProvider implements ServerPaymentProvider {
  readonly mode = "production" as const;
  async initiatePayment(): ReturnType<typeof initiateDemoPayment> {
    throw new Error("PRODUCTION_PAYMENT_PROVIDER_UNAVAILABLE");
  }
}
