import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createAppwriteAccountClient } from "@/lib/appwrite.config";
import { SESSION_COOKIE } from "@/lib/auth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("userId");
  const secret = url.searchParams.get("secret");
  if (!userId || !secret || userId.length > 36 || secret.length > 256) return NextResponse.redirect(new URL("/verify-email?error=invalid", url.origin));
  const jar = await cookies();
  const client = createAppwriteAccountClient(jar.get(SESSION_COOKIE)?.value);
  if (!client) return NextResponse.redirect(new URL("/sign-in?error=setup", url.origin));
  try {
    await client.account.updateVerification(userId, secret);
    return NextResponse.redirect(new URL("/", url.origin));
  } catch {
    return NextResponse.redirect(new URL("/verify-email?error=invalid", url.origin));
  }
}
