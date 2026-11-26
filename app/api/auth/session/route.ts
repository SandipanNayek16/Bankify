import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth";
import { isSameOriginRequest } from "@/lib/server/http";

export async function GET() {
  const jar = await cookies();
  const hadSession = Boolean(jar.get(SESSION_COOKIE)?.value);
  let user;
  try { user = await requireUser(); }
  catch { return NextResponse.json({ error: "Authentication service is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store, private" } }); }
  const response = NextResponse.json({ user }, { headers: { "Cache-Control": "no-store, private" } });
  if (hadSession && !user) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  return NextResponse.json({ signedOut: true }, { headers: { "Cache-Control": "no-store, private" } });
}
