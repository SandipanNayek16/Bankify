import { BANK_DIRECTORY } from "./bank-directory";
export { BANK_DIRECTORY };

export type DemoAccount = {
  id: string;
  bankId: string;
  bankName: string;
  accountType: "Savings" | "Salary" | "Current" | "Joint";
  mask: string;
  balancePaise: number;
  accent: string;
  network: "RuPay" | "Visa" | "Mastercard";
};

export type DemoTransaction = {
  id: string;
  accountId: string;
  merchant: string;
  category: string;
  mode: string;
  amountPaise: number;
  status: "Received" | "Processing" | "Pending" | "Successful" | "Failed" | "Reversed";
  createdAt: string;
  reference: string;
  note?: string;
};

export type DemoRecurringPayment = {
  id: string;
  name: string;
  amountPaise: number;
  frequency: "Weekly" | "Monthly" | "Quarterly" | "Yearly";
  nextDueAt: string;
  active: boolean;
};

export type DemoNotification = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
};

export type DemoState = {
  version: 1;
  userName: string;
  accounts: DemoAccount[];
  transactions: DemoTransaction[];
  beneficiaries: { id: string; name: string; upiId: string }[];
  budgets: { category: string; limitPaise: number }[];
  savingsGoals: { id: string; name: string; targetPaise: number; savedPaise: number; targetDate?: string }[];
  recurringPayments: DemoRecurringPayment[];
  notifications: DemoNotification[];
  theme: "light" | "dark";
};

export const DEMO_STORAGE_KEY = "bankify-india-demo-v1";

export function parseDemoState(raw: string | null): DemoState | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const data = value as Partial<DemoState>;
    if (data.version !== 1 || typeof data.userName !== "string" || !Array.isArray(data.accounts) || !Array.isArray(data.transactions) || !Array.isArray(data.beneficiaries) || !Array.isArray(data.budgets) || (data.theme !== "light" && data.theme !== "dark")) return null;
    const accounts = data.accounts.filter((item): item is DemoAccount => Boolean(item && typeof item === "object" && typeof item.id === "string" && item.id.length <= 64 && typeof item.bankId === "string" && BANK_DIRECTORY.some((bank) => bank.id === item.bankId) && typeof item.bankName === "string" && item.bankName.length <= 100 && typeof item.mask === "string" && /^\d{4}$/.test(item.mask) && Number.isSafeInteger(item.balancePaise) && item.balancePaise! >= 0 && typeof item.accent === "string" && /^#[0-9a-f]{6}$/i.test(item.accent) && ["Savings", "Salary", "Current", "Joint"].includes(item.accountType) && ["RuPay", "Visa", "Mastercard"].includes(item.network)));
    if (accounts.length !== data.accounts.length) return null;
    const accountIds = new Set(accounts.map((account) => account.id));
    if (accountIds.size !== accounts.length) return null;
    const transactions = data.transactions.filter((item): item is DemoTransaction => Boolean(item && typeof item === "object" && typeof item.id === "string" && item.id.length <= 64 && typeof item.accountId === "string" && accountIds.has(item.accountId) && typeof item.merchant === "string" && item.merchant.length <= 120 && typeof item.category === "string" && item.category.length <= 60 && typeof item.mode === "string" && ["UPI", "IMPS", "NEFT", "RTGS", "QR payment", "Own transfer", "Bill pay", "RuPay"].includes(item.mode) && Number.isSafeInteger(item.amountPaise) && typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt)) && typeof item.reference === "string" && item.reference.length <= 80 && (item.note === undefined || (typeof item.note === "string" && item.note.length <= 120)) && ["Received", "Processing", "Pending", "Successful", "Failed", "Reversed"].includes(item.status as string)));
    if (transactions.length !== data.transactions.length) return null;
    const beneficiaries = data.beneficiaries.filter((item) => Boolean(item && typeof item === "object" && typeof item.id === "string" && item.id.length <= 64 && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 60 && typeof item.upiId === "string" && item.upiId.length <= 64 && validateUPI(item.upiId)));
    const budgets = data.budgets.filter((item) => Boolean(item && typeof item === "object" && typeof item.category === "string" && item.category.trim().length > 0 && item.category.length <= 60 && Number.isSafeInteger(item.limitPaise) && item.limitPaise! >= 0));
    const goals = data.savingsGoals === undefined ? [{ id: "goal-main", name: "Emergency fund", targetPaise: 15_000_000, savedPaise: 6_250_000 }] : data.savingsGoals.filter((item) => Boolean(item && typeof item === "object" && typeof item.id === "string" && item.id.length <= 64 && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 60 && Number.isSafeInteger(item.targetPaise) && item.targetPaise! > 0 && Number.isSafeInteger(item.savedPaise) && item.savedPaise! >= 0 && item.savedPaise! <= item.targetPaise! && (item.targetDate === undefined || (typeof item.targetDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.targetDate) && new Date(`${item.targetDate}T00:00:00.000Z`).toISOString().slice(0, 10) === item.targetDate))));
    const recurringPayments = data.recurringPayments === undefined ? [] : data.recurringPayments.filter((item) => Boolean(item && typeof item === "object" && typeof item.id === "string" && item.id.length <= 64 && typeof item.name === "string" && item.name.trim().length > 0 && item.name.length <= 80 && Number.isSafeInteger(item.amountPaise) && item.amountPaise! > 0 && ["Weekly", "Monthly", "Quarterly", "Yearly"].includes(item.frequency) && typeof item.nextDueAt === "string" && Number.isFinite(Date.parse(item.nextDueAt)) && typeof item.active === "boolean"));
    const notifications = data.notifications === undefined ? [] : data.notifications.filter((item) => Boolean(item && typeof item === "object" && typeof item.id === "string" && item.id.length <= 80 && typeof item.title === "string" && item.title.length > 0 && item.title.length <= 120 && typeof item.body === "string" && item.body.length <= 500 && typeof item.createdAt === "string" && Number.isFinite(Date.parse(item.createdAt)) && (item.readAt === undefined || (typeof item.readAt === "string" && Number.isFinite(Date.parse(item.readAt))))));
    if (beneficiaries.length !== data.beneficiaries.length || budgets.length !== data.budgets.length || (data.savingsGoals !== undefined && goals.length !== data.savingsGoals.length) || (data.recurringPayments !== undefined && recurringPayments.length !== data.recurringPayments.length) || (data.notifications !== undefined && notifications.length !== data.notifications.length)) return null;
    if (new Set(transactions.map((txn) => txn.id)).size !== transactions.length || new Set(beneficiaries.map((item) => item.id)).size !== beneficiaries.length || new Set(budgets.map((item) => item.category)).size !== budgets.length) return null;
    if (new Set(recurringPayments.map((item) => item.id)).size !== recurringPayments.length) return null;
    if (new Set(notifications.map((item) => item.id)).size !== notifications.length) return null;
    return { version: 1, userName: data.userName.slice(0, 60), accounts, transactions, beneficiaries, budgets, savingsGoals: goals, recurringPayments, notifications, theme: data.theme };
  } catch {
    return null;
  }
}

const ago = (days: number, hour: number) => {
  const istNow = new Date(Date.now() + 330 * 60_000);
  const utcTimestamp = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() - days, hour, 20) - 330 * 60_000;
  return new Date(utcTimestamp).toISOString();
};

export function createDemoState(): DemoState {
  const accounts: DemoAccount[] = [
    { id: "acct-sbi", bankId: "sbi", bankName: "State Bank of India", accountType: "Salary", mask: "4821", balancePaise: 15_250_000, accent: "#2d6da8", network: "RuPay" },
    { id: "acct-hdfc", bankId: "hdfc", bankName: "HDFC Bank", accountType: "Savings", mask: "9032", balancePaise: 21_000_000, accent: "#be3c48", network: "Visa" },
    { id: "acct-icici", bankId: "icici", bankName: "ICICI Bank", accountType: "Savings", mask: "7214", balancePaise: 8_725_000, accent: "#ab3c2b", network: "Mastercard" },
    { id: "acct-axis", bankId: "axis", bankName: "Axis Bank", accountType: "Current", mask: "6518", balancePaise: 3_600_000, accent: "#762c78", network: "Visa" },
  ];
  const transactions: DemoTransaction[] = [
    { id: "txn-1", accountId: "acct-hdfc", merchant: "Swiggy", category: "Food & dining", mode: "UPI", amountPaise: -45_000, status: "Successful", createdAt: ago(0, 13), reference: "BNK240001", note: "Lunch" },
    { id: "txn-2", accountId: "acct-sbi", merchant: "Monthly salary", category: "Income", mode: "NEFT", amountPaise: 8_500_000, status: "Successful", createdAt: ago(1, 9), reference: "BNK240002" },
    { id: "txn-3", accountId: "acct-icici", merchant: "Amazon India", category: "Shopping", mode: "UPI", amountPaise: -249_900, status: "Successful", createdAt: ago(1, 18), reference: "BNK240003" },
    { id: "txn-4", accountId: "acct-axis", merchant: "Reliance Jio", category: "Bills", mode: "UPI", amountPaise: -29_900, status: "Successful", createdAt: ago(2, 11), reference: "BNK240004" },
    { id: "txn-5", accountId: "acct-hdfc", merchant: "DMart", category: "Groceries", mode: "RuPay", amountPaise: -187_350, status: "Successful", createdAt: ago(3, 17), reference: "BNK240005" },
    { id: "txn-6", accountId: "acct-sbi", merchant: "IRCTC", category: "Travel", mode: "UPI", amountPaise: -154_000, status: "Successful", createdAt: ago(5, 8), reference: "BNK240006" },
    { id: "txn-7", accountId: "acct-icici", merchant: "Zomato", category: "Food & dining", mode: "UPI", amountPaise: -612_00, status: "Successful", createdAt: ago(6, 20), reference: "BNK240007" },
    { id: "txn-8", accountId: "acct-hdfc", merchant: "Electricity bill", category: "Bills", mode: "Bill pay", amountPaise: -168_500, status: "Successful", createdAt: ago(8, 10), reference: "BNK240008" },
    { id: "txn-9", accountId: "acct-sbi", merchant: "Flipkart", category: "Shopping", mode: "UPI", amountPaise: -1_299_00, status: "Successful", createdAt: ago(10, 15), reference: "BNK240009" },
    { id: "txn-10", accountId: "acct-axis", merchant: "Local market", category: "Groceries", mode: "UPI", amountPaise: -86_000, status: "Successful", createdAt: ago(12, 12), reference: "BNK240010" },
    { id: "txn-11", accountId: "acct-hdfc", merchant: "SIP investment", category: "Investments", mode: "UPI", amountPaise: -5_000_00, status: "Successful", createdAt: ago(15, 10), reference: "BNK240011" },
    { id: "txn-12", accountId: "acct-sbi", merchant: "Zomato", category: "Food & dining", mode: "UPI", amountPaise: -385_00, status: "Successful", createdAt: ago(19, 20), reference: "BNK240012" },
  ];
  return {
    version: 1,
    userName: "Aarav Sharma",
    accounts,
    transactions,
    beneficiaries: [{ id: "ben-1", name: "Priya Sharma", upiId: "priya@okaxis" }, { id: "ben-2", name: "Rahul Mehta", upiId: "rahul@oksbi" }],
    budgets: [{ category: "Food & dining", limitPaise: 12_000_00 }, { category: "Shopping", limitPaise: 15_000_00 }, { category: "Bills", limitPaise: 8_000_00 }, { category: "Groceries", limitPaise: 10_000_00 }],
    savingsGoals: [{ id: "goal-main", name: "Emergency fund", targetPaise: 15_000_000, savedPaise: 6_250_000 }],
    recurringPayments: [
      { id: "recurring-electricity", name: "Electricity bill", amountPaise: 1_685_00, frequency: "Monthly", nextDueAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), active: true },
      { id: "recurring-mobile", name: "Mobile postpaid", amountPaise: 599_00, frequency: "Monthly", nextDueAt: new Date(Date.now() + 6 * 86_400_000).toISOString(), active: true },
      { id: "recurring-streaming", name: "Streaming subscription", amountPaise: 649_00, frequency: "Monthly", nextDueAt: new Date(Date.now() + 12 * 86_400_000).toISOString(), active: true },
    ],
    notifications: [
      { id: "notice-budget", title: "Budget check-in", body: "Your food & dining budget is ready to review.", createdAt: ago(0, 8) },
      { id: "notice-recurring", title: "Upcoming bill reminder", body: "Electricity bill is due soon. This reminder will not make a payment.", createdAt: ago(0, 8) },
    ],
    theme: "light",
  };
}

export function formatINR(paise: number, compact = false) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2,
    notation: compact ? "compact" : "standard",
  }).format(paise / 100);
}

export function validateUPI(value: string) {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/.test(value.trim());
}

export function validateIFSC(value: string) {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value.trim().toUpperCase());
}

export function makeReference() {
  return `BNK${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
}

export function createLinkedDemoAccount(bankId: string): DemoAccount | null {
  const bank = BANK_DIRECTORY.find((item) => item.id === bankId);
  if (!bank) return null;
  return {
    id: `acct-${bankId}-${crypto.randomUUID()}`,
    bankId,
    bankName: bank.name,
    accountType: "Savings",
    mask: String(crypto.getRandomValues(new Uint16Array(1))[0] % 9000 + 1000),
    balancePaise: 0,
    accent: bank.accent,
    network: "RuPay",
  };
}
