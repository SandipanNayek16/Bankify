import { NextResponse } from "next/server";
import { requireVerifiedUser } from "@/lib/auth";
import { reconcileUserLedger } from "@/lib/server/reconciliation";

export async function GET() {
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 });
  try {
    return NextResponse.json(await reconcileUserLedger(user.id), { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof Error && error.message === "DATABASE_UNAVAILABLE") return NextResponse.json({ error: "PostgreSQL is unavailable." }, { status: 503 });
    return NextResponse.json({ error: "Ledger reconciliation failed." }, { status: 503 });
  }
}
