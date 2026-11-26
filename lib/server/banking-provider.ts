import { BANK_DIRECTORY, type DemoAccount } from "@/lib/demo-bank";
import { getPrisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { randomInt } from "node:crypto";

export interface ServerBankingProvider {
  readonly mode: "mock" | "account-aggregator-sandbox" | "production";
  connectBank(userId: string, bankId: string, accountType: DemoAccount["accountType"]): Promise<DemoAccount>;
  disconnectBank(userId: string, accountId: string): Promise<void>;
}

export class PostgresMockBankingProvider implements ServerBankingProvider {
  readonly mode = "mock" as const;

  async connectBank(userId: string, bankId: string, accountType: DemoAccount["accountType"]) {
    const prisma = getPrisma();
    if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
    const bank = BANK_DIRECTORY.find((item) => item.id === bankId);
    if (!bank) throw new Error("BANK_NOT_FOUND");
    const account = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<{ locked: number }[]>(Prisma.sql`
        WITH acquired AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))
        )
        SELECT 1::int AS locked FROM acquired
      `);
      return tx.bankAccount.create({ data: { userId, bankId, nickname: `${bank.name} ${accountType}`, accountType, maskedNumber: String(randomInt(1000, 10_000)), balancePaise: BigInt(0), isDemo: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { id: account.id, bankId, bankName: bank.name, accountType, mask: account.maskedNumber, balancePaise: 0, accent: bank.accent, network: "RuPay" as const };
  }

  async disconnectBank(userId: string, accountId: string) {
    const prisma = getPrisma();
    if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<{ locked: number }[]>(Prisma.sql`
        WITH acquired AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))
        )
        SELECT 1::int AS locked FROM acquired
      `);
      const account = await tx.bankAccount.findFirst({ where: { id: accountId, userId }, include: { ledgerEntries: { take: 1 } } });
      if (!account) throw new Error("ACCOUNT_NOT_FOUND");
      if (!account.isDemo) throw new Error("REAL_ACCOUNT_CANNOT_BE_DISCONNECTED");
      if (account.balancePaise !== BigInt(0) || account.ledgerEntries.length > 0) throw new Error("ACCOUNT_HAS_ACTIVITY");
      const count = await tx.bankAccount.count({ where: { userId } });
      if (count <= 1) throw new Error("LAST_ACCOUNT");
      await tx.bankAccount.delete({ where: { id: account.id } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}

export class UnavailableProductionBankingProvider implements ServerBankingProvider {
  readonly mode = "production" as const;
  async connectBank(): Promise<DemoAccount> { throw new Error("PRODUCTION_BANKING_UNAVAILABLE"); }
  async disconnectBank(): Promise<void> { throw new Error("PRODUCTION_BANKING_UNAVAILABLE"); }
}
