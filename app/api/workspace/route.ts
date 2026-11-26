import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { loadUserWorkspace } from "@/lib/server/workspace";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";

export async function GET() {
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required for a persistent workspace." }, { status: 401 });
  try {
    const workspace = await loadUserWorkspace(user);
    return NextResponse.json(workspace, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof Error && error.message === "DATABASE_UNAVAILABLE") return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 });
    return NextResponse.json({ error: "Could not load the persistent workspace." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  let body: unknown;
  try { body = await readJsonLimited(request, 4096); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = z.object({ displayName: z.string().trim().min(2).max(60) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a display name between 2 and 60 characters." }, { status: 400 });
  const prisma = getPrisma();
  if (!prisma) return NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 });
  try {
    await prisma.userProfile.update({ where: { id: user.id }, data: { displayName: parsed.data.displayName } });
    return NextResponse.json({ displayName: parsed.data.displayName });
  } catch {
    return NextResponse.json({ error: "Profile could not be updated." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const user = await requireVerifiedUser();
  if (!user) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });
  let body: unknown;
  try { body = await readJsonLimited(request, 4096); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = z.object({ action: z.literal("reset-demo-workspace") }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Reset request is invalid." }, { status: 400 });
  try {
    const workspace = await loadUserWorkspace(user, { reset: true });
    return NextResponse.json(workspace, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    if (error instanceof Error && error.message === "REAL_RECORDS_PRESENT") return NextResponse.json({ error: "Reset is limited to simulated records." }, { status: 409 });
    return NextResponse.json({ error: "The demo workspace could not be reset." }, { status: 503 });
  }
}
