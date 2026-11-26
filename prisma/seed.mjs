import { PrismaClient } from "@prisma/client";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to seed Indian bank metadata.");
const prisma = new PrismaClient();
const banks = [
  ["sbi", "State Bank of India", "#2d6da8"], ["hdfc", "HDFC Bank", "#be3c48"], ["icici", "ICICI Bank", "#ab3c2b"],
  ["axis", "Axis Bank", "#762c78"], ["pnb", "Punjab National Bank", "#8e2537"], ["bob", "Bank of Baroda", "#e67932"],
  ["kotak", "Kotak Mahindra Bank", "#d14c42"], ["canara", "Canara Bank", "#1d7186"], ["union", "Union Bank of India", "#197e61"],
  ["idfc", "IDFC FIRST Bank", "#a92c39"], ["indian", "Indian Bank", "#2469a1"], ["indusind", "IndusInd Bank", "#893e84"],
  ["federal", "Federal Bank", "#246c91"], ["yes", "YES BANK", "#245da3"], ["boi", "Bank of India", "#1e6696"],
];

try {
  for (const [id, name, accent] of banks) await prisma.bank.upsert({ where: { id }, update: { name, accent }, create: { id, name, accent, metadata: { country: "IN", currency: "INR", simulated: true } } });
  console.log(`Seeded ${banks.length} Indian bank records.`);
} finally {
  await prisma.$disconnect();
}
