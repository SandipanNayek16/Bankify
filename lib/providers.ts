import { BANK_DIRECTORY, DemoAccount, DemoTransaction, makeReference } from "@/lib/demo-bank";

export type BankingProvider = {
  readonly mode: "mock" | "account-aggregator-sandbox" | "production";
  listAccounts(): Promise<DemoAccount[]>;
  connectBank(bankId: string, accountType?: DemoAccount["accountType"]): Promise<DemoAccount>;
  disconnectBank(accountId: string): Promise<void>;
};

export type PaymentRequest = {
  idempotencyKey: string;
  sourceAccountId: string;
  recipient: string;
  amountPaise: number;
  mode: "UPI" | "IMPS" | "NEFT" | "RTGS" | "QR payment";
};

export type PaymentResult = { transaction: DemoTransaction; balancePaise: number };

export type PaymentProvider = {
  readonly mode: "mock" | "razorpayx-sandbox" | "production";
  initiatePayment(request: PaymentRequest, accounts: DemoAccount[]): Promise<PaymentResult>;
};

export class MockBankingProvider implements BankingProvider {
  readonly mode = "mock" as const;
  constructor(private accounts: DemoAccount[]) {}
  async listAccounts() { return this.accounts.map((account) => ({ ...account })); }
  async connectBank(bankId: string, accountType: DemoAccount["accountType"] = "Savings") {
    const bank = BANK_DIRECTORY.find((entry) => entry.id === bankId);
    if (!bank) throw new Error("Bank is not in the demo directory");
    const account: DemoAccount = { id: `acct-${bankId}-${crypto.randomUUID()}`, bankId, bankName: bank.name, accountType, mask: String(crypto.getRandomValues(new Uint16Array(1))[0] % 9000 + 1000), balancePaise: 0, accent: bank.accent, network: "RuPay" };
    this.accounts = [...this.accounts, account];
    return { ...account };
  }
  async disconnectBank(accountId: string) {
    const account = this.accounts.find((item) => item.id === accountId);
    if (!account) throw new Error("Demo account was not found");
    if (account.balancePaise !== 0) throw new Error("Move the demo balance before disconnecting the account");
    if (this.accounts.length <= 1) throw new Error("At least one demo account must remain linked");
    this.accounts = this.accounts.filter((item) => item.id !== accountId);
  }
}

const mockResults = new Map<string, PaymentResult>();

export class MockPaymentProvider implements PaymentProvider {
  readonly mode = "mock" as const;
  async initiatePayment(request: PaymentRequest, accounts: DemoAccount[]): Promise<PaymentResult> {
    if (!request.idempotencyKey || request.idempotencyKey.length > 120) throw new Error("A valid idempotency key is required");
    const existing = mockResults.get(request.idempotencyKey);
    if (existing) return existing;
    if (!Number.isSafeInteger(request.amountPaise) || request.amountPaise <= 0) throw new Error("Amount must be a positive whole number of paise");
    const source = accounts.find((account) => account.id === request.sourceAccountId);
    if (!source) throw new Error("Source account was not found");
    if (source.balancePaise < request.amountPaise) throw new Error("Insufficient demo balance");
    const transaction: DemoTransaction = {
      id: crypto.randomUUID(), accountId: source.id, merchant: request.recipient,
      category: "Transfer", mode: request.mode, amountPaise: -request.amountPaise,
      status: "Successful", createdAt: new Date().toISOString(), reference: makeReference(),
    };
    const result = { transaction, balancePaise: source.balancePaise - request.amountPaise };
    mockResults.set(request.idempotencyKey, result);
    return result;
  }
}

/** Provider slot intentionally fails closed until an authorized sandbox adapter exists. */
export class UnavailableBankingProvider implements BankingProvider {
  readonly mode: "account-aggregator-sandbox" | "production";
  constructor(mode: "account-aggregator-sandbox" | "production") { this.mode = mode; }
  async listAccounts(): Promise<DemoAccount[]> { throw new Error(`${this.mode} banking is not configured`); }
  async connectBank(): Promise<DemoAccount> { throw new Error(`${this.mode} banking is not configured`); }
  async disconnectBank(): Promise<void> { throw new Error(`${this.mode} banking is not configured`); }
}

/** Production payments are deliberately unavailable; no mock response is returned. */
export class UnavailablePaymentProvider implements PaymentProvider {
  readonly mode: "razorpayx-sandbox" | "production";
  constructor(mode: "razorpayx-sandbox" | "production") { this.mode = mode; }
  async initiatePayment(): Promise<PaymentResult> { throw new Error(`${this.mode} payments are not configured`); }
}

/** A deterministic boundary marker for the browser-only simulated payment flow. */
export const mockPaymentMode = "mock" as const;
