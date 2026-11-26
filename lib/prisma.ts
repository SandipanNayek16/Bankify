import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { bankifyPrisma?: PrismaClient };

export function getPrisma() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  if (!globalForPrisma.bankifyPrisma) {
    const adapter = new PrismaPg({ connectionString, max: 8, connectionTimeoutMillis: 5_000 });
    globalForPrisma.bankifyPrisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.bankifyPrisma;
}
