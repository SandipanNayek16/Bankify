import { BANK_DIRECTORY, createDemoState, type DemoState } from "@/lib/demo-bank";
import { Prisma } from "@prisma/client";
import { istMonthKey } from "@/lib/finance";
import { getPrisma } from "@/lib/prisma";
import { randomUUID } from "node:crypto";

const accountSeed = [
  { bankId: "sbi", nickname: "Salary account", accountType: "Salary", mask: "4821", balancePaise: 15_250_000 },
  { bankId: "hdfc", nickname: "Everyday savings", accountType: "Savings", mask: "9032", balancePaise: 21_000_000 },
  { bankId: "icici", nickname: "Travel savings", accountType: "Savings", mask: "7214", balancePaise: 8_725_000 },
  { bankId: "axis", nickname: "Current account", accountType: "Current", mask: "6518", balancePaise: 3_600_000 },
];

export async function loadUserWorkspace(user: { id: string; email: string; name: string }, options: { reset?: boolean } = {}): Promise<DemoState> {
  const prisma = getPrisma();
  if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
  const defaults = createDemoState();
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw<{ locked: number }[]>(Prisma.sql`
      WITH acquired AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${user.id}, 0))
      )
      SELECT 1::int AS locked FROM acquired
    `);
    if (options.reset) {
      const realAccounts = await tx.bankAccount.count({ where: { userId: user.id, isDemo: false } });
      if (realAccounts > 0) throw new Error("REAL_RECORDS_PRESENT");
      await tx.paymentRequest.deleteMany({ where: { userId: user.id } });
      await tx.ledgerTransaction.deleteMany({ where: { userId: user.id } });
      await tx.bankAccount.deleteMany({ where: { userId: user.id, isDemo: true } });
      await tx.beneficiary.deleteMany({ where: { userId: user.id } });
      await tx.budget.deleteMany({ where: { userId: user.id } });
      await tx.savingsGoal.deleteMany({ where: { userId: user.id } });
      await tx.recurringPayment.deleteMany({ where: { userId: user.id } });
      await tx.notification.deleteMany({ where: { userId: user.id } });
      await tx.userProfile.update({ where: { id: user.id }, data: { workspaceInitialized: false } });
      await tx.auditLog.create({ data: { userId: user.id, action: "DEMO_WORKSPACE_RESET", metadata: { simulatedOnly: true } } });
    }
    const profile = await tx.userProfile.upsert({ where: { id: user.id }, update: { email: user.email }, create: { id: user.id, email: user.email, displayName: user.name } });
    for (const bank of BANK_DIRECTORY) await tx.bank.upsert({ where: { id: bank.id }, update: { name: bank.name, accent: bank.accent }, create: { id: bank.id, name: bank.name, accent: bank.accent, metadata: { country: "IN", currency: "INR", simulated: true } } });
    if (!profile.workspaceInitialized) {
      const existing = await tx.bankAccount.count({ where: { userId: user.id } });
      if (existing === 0) {
        await tx.bankAccount.createMany({ data: accountSeed.map((account) => ({ userId: user.id, bankId: account.bankId, nickname: account.nickname, accountType: account.accountType, maskedNumber: account.mask, balancePaise: BigInt(account.balancePaise), isDemo: true })) });
        const accounts = await tx.bankAccount.findMany({ where: { userId: user.id }, select: { id: true, balancePaise: true } });
        const total = accounts.reduce((sum, account) => sum + account.balancePaise, BigInt(0));
        await tx.ledgerTransaction.create({ data: {
          userId: user.id, reference: `OPEN-${randomUUID()}`, idempotencyKey: `workspace-opening-${user.id}`,
          status: "Successful", mode: "Own transfer", category: "Opening balance", description: "Opening demo balances",
          entries: { create: [...accounts.map((account) => ({ accountId: account.id, amountPaise: account.balancePaise })), { accountId: null, amountPaise: -total, counterparty: "simulated opening balance" }] },
        } });
      }
      const month = istMonthKey(new Date());
      await tx.budget.createMany({ data: defaults.budgets.map((budget) => ({ userId: user.id, category: budget.category, month, limitPaise: BigInt(budget.limitPaise) })), skipDuplicates: true });
      await tx.beneficiary.createMany({ data: defaults.beneficiaries.map((beneficiary) => ({ id: `${user.id}-${beneficiary.id}`, userId: user.id, name: beneficiary.name, upiId: beneficiary.upiId })), skipDuplicates: true });
      await tx.savingsGoal.createMany({ data: defaults.savingsGoals.map((goal) => ({ id: `${user.id}-${goal.id}`, userId: user.id, name: goal.name, targetPaise: BigInt(goal.targetPaise), savedPaise: BigInt(goal.savedPaise) })), skipDuplicates: true });
      await tx.recurringPayment.createMany({ data: defaults.recurringPayments.map((item) => ({ id: `${user.id}-${item.id}`, userId: user.id, name: item.name, amountPaise: BigInt(item.amountPaise), frequency: item.frequency, nextDueAt: new Date(item.nextDueAt), active: item.active })), skipDuplicates: true });
      await tx.notification.createMany({ data: defaults.notifications.map((item) => ({ id: `${user.id}-${item.id}`, userId: user.id, title: item.title, body: item.body, createdAt: new Date(item.createdAt) })), skipDuplicates: true });
      await tx.userProfile.update({ where: { id: user.id }, data: { workspaceInitialized: true } });
    }
  }, { isolationLevel: "Serializable" });

  const [profile, accounts, transactions, budgets, beneficiaries, savingsGoals, recurringPayments, notifications] = await Promise.all([
    prisma.userProfile.findUniqueOrThrow({ where: { id: user.id } }),
    prisma.bankAccount.findMany({ where: { userId: user.id }, include: { bank: true }, orderBy: { createdAt: "asc" } }),
    prisma.ledgerTransaction.findMany({ where: { userId: user.id }, include: { entries: true }, orderBy: { createdAt: "desc" } }),
    prisma.budget.findMany({ where: { userId: user.id, month: istMonthKey(new Date()) } }),
    prisma.beneficiary.findMany({ where: { userId: user.id }, orderBy: { name: "asc" } }),
    prisma.savingsGoal.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } }),
    prisma.recurringPayment.findMany({ where: { userId: user.id }, orderBy: { nextDueAt: "asc" } }),
    prisma.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  safePaise(accounts.reduce((sum, account) => sum + account.balancePaise, BigInt(0)));
  return {
    ...defaults,
    userName: profile.displayName,
    accounts: accounts.map((account) => ({ id: account.id, bankId: account.bankId, bankName: account.bank.name, accountType: account.accountType as DemoState["accounts"][number]["accountType"], mask: account.maskedNumber, balancePaise: safePaise(account.balancePaise), accent: account.bank.accent, network: "RuPay" as const })),
    transactions: transactions.flatMap((transaction) => transaction.entries.filter((entry) => entry.accountId).map((entry) => ({ id: `${transaction.id}-${entry.accountId}`, accountId: entry.accountId!, merchant: transaction.description, category: transaction.category, mode: transaction.mode, amountPaise: safePaise(entry.amountPaise), status: transaction.status as DemoState["transactions"][number]["status"], createdAt: transaction.createdAt.toISOString(), reference: transaction.reference, note: transaction.remarks ?? undefined }))),
    budgets: budgets.map((budget) => ({ category: budget.category, limitPaise: safePaise(budget.limitPaise) })),
    beneficiaries: beneficiaries.flatMap((beneficiary) => beneficiary.upiId ? [{ id: beneficiary.id, name: beneficiary.name, upiId: beneficiary.upiId }] : []),
    savingsGoals: savingsGoals.map((goal) => ({ id: goal.id, name: goal.name, targetPaise: safePaise(goal.targetPaise), savedPaise: safePaise(goal.savedPaise), targetDate: goal.targetDate?.toISOString().slice(0, 10) })),
    recurringPayments: recurringPayments.map((item) => ({ id: item.id, name: item.name, amountPaise: safePaise(item.amountPaise), frequency: item.frequency as DemoState["recurringPayments"][number]["frequency"], nextDueAt: item.nextDueAt.toISOString(), active: item.active })),
    notifications: notifications.map((item) => ({ id: item.id, title: item.title, body: item.body, createdAt: item.createdAt.toISOString(), readAt: item.readAt?.toISOString() })),
  };
}

function safePaise(amount: bigint) {
  const converted = Number(amount);
  if (!Number.isSafeInteger(converted)) throw new Error("FINANCIAL_AMOUNT_OUT_OF_RANGE");
  return converted;
}
