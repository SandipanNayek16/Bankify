import { Prisma } from "@prisma/client";
import { getPrisma } from "@/lib/prisma";

/** Atomic PostgreSQL fixed-window limit shared across app instances. */
export async function consumePaymentRateLimit(userId: string, limit = 20, windowSeconds = 60, scope = "payment") {
  const prisma = getPrisma();
  if (!prisma) throw new Error("DATABASE_UNAVAILABLE");
  const bucket = `${scope}:${userId}`;
  const rows = await prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
    INSERT INTO "RateLimitBucket" ("bucket", "count", "expiresAt")
    VALUES (${bucket}, 1, NOW() + (${windowSeconds} * INTERVAL '1 second'))
    ON CONFLICT ("bucket") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."expiresAt" <= NOW() THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "expiresAt" = CASE WHEN "RateLimitBucket"."expiresAt" <= NOW() THEN NOW() + (${windowSeconds} * INTERVAL '1 second') ELSE "RateLimitBucket"."expiresAt" END
    RETURNING "count"
  `);
  return rows[0]?.count <= limit;
}
