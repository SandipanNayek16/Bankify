import { getPrisma } from "@/lib/prisma";

export async function reconcileUserLedger(userId: string) {
  const prisma = getPrisma();
  if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
  const accounts = await prisma.bankAccount.findMany({ where: { userId }, select: { id: true, balancePaise: true } });
  const totals = accounts.length
    ? await prisma.ledgerEntry.groupBy({ by: ["accountId"], where: { accountId: { in: accounts.map((account) => account.id) } }, _sum: { amountPaise: true } })
    : [];
  const ledgerByAccount = new Map(totals.map((total) => [total.accountId, total._sum.amountPaise ?? BigInt(0)]));
  const differences = accounts.flatMap((account) => {
    const ledgerPaise = ledgerByAccount.get(account.id) ?? BigInt(0);
    return ledgerPaise === account.balancePaise ? [] : [{ accountId: account.id, accountBalancePaise: account.balancePaise.toString(), ledgerBalancePaise: ledgerPaise.toString() }];
  });
  return { reconciled: differences.length === 0, checkedAccounts: accounts.length, differences };
}
