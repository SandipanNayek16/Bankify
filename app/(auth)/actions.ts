"use server";

import { ID } from "node-appwrite";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createAppwriteAccountClient } from "@/lib/appwrite.config";
import { SESSION_COOKIE } from "@/lib/auth";
import { requireUser } from "@/lib/auth";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(256),
});

function appUrl() {
  const value = process.env.APP_URL;
  if (!value) throw new Error("APP_URL must be configured for secure authentication links.");
  const url = new URL(value);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") throw new Error("APP_URL must use HTTPS in production.");
  return url;
}

async function enforceAuthRateLimit(identity: string, scope: string, limit: number, windowSeconds: number, failurePath: string) {
  const requestHeaders = await headers();
  const ip = requestHeaders.get("x-real-ip") ?? requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const bucketId = createHash("sha256").update(`${ip.toLowerCase()}|${identity.toLowerCase()}`).digest("hex");
  try {
    if (!await consumePaymentRateLimit(bucketId, limit, windowSeconds, scope)) redirect(`${failurePath}?error=throttled`);
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    redirect(`${failurePath}?error=unavailable`);
  }
}

export async function signInAction(formData: FormData) {
  const parsed = credentialsSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) redirect("/sign-in?error=invalid");
  await enforceAuthRateLimit(parsed.data.email, "auth-sign-in", 8, 900, "/sign-in");
  const appwrite = createAppwriteAccountClient();
  if (!appwrite) redirect("/sign-in?error=setup");
  try {
    const session = await appwrite.account.createEmailPasswordSession(parsed.data.email, parsed.data.password);
    const jar = await cookies();
    jar.set(SESSION_COOKIE, session.secret, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(session.expire) });
    const userClient = createAppwriteAccountClient(session.secret);
    const user = await userClient!.account.get();
    if (!user.emailVerification) redirect("/verify-email");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    redirect("/sign-in?error=credentials");
  }
  redirect("/");
}

export async function signUpAction(formData: FormData) {
  const parsed = z.object({ name: z.string().trim().min(2).max(128), ...credentialsSchema.shape }).safeParse({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) redirect("/sign-up?error=invalid");
  await enforceAuthRateLimit(parsed.data.email, "auth-sign-up", 5, 3600, "/sign-up");
  const appwrite = createAppwriteAccountClient();
  if (!appwrite) redirect("/sign-up?error=setup");
  try {
    await appwrite.account.create({ userId: ID.unique(), email: parsed.data.email, password: parsed.data.password, name: parsed.data.name });
    const session = await appwrite.account.createEmailPasswordSession(parsed.data.email, parsed.data.password);
    const jar = await cookies();
    jar.set(SESSION_COOKIE, session.secret, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: new Date(session.expire) });
    const client = createAppwriteAccountClient(session.secret);
    await client!.account.createVerification(`${appUrl().origin}/auth/verify`);
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    redirect("/sign-up?error=registration");
  }
  redirect("/verify-email?sent=1");
}

export async function recoveryAction(formData: FormData) {
  const email = z.string().trim().email().safeParse(formData.get("email"));
  if (!email.success) redirect("/forgot-password?error=invalid");
  await enforceAuthRateLimit(email.data, "auth-recovery", 4, 900, "/forgot-password");
  const appwrite = createAppwriteAccountClient();
  if (!appwrite) redirect("/forgot-password?error=setup");
  try {
    await appwrite.account.createRecovery(email.data, `${appUrl().origin}/reset-password`);
  } catch { /* Avoid revealing whether an account exists. */ }
  redirect("/forgot-password?sent=1");
}

export async function resetPasswordAction(formData: FormData) {
  const parsed = z.object({ userId: z.string().min(1).max(36), secret: z.string().min(1).max(256), password: z.string().min(8).max(256) }).safeParse({ userId: formData.get("userId"), secret: formData.get("secret"), password: formData.get("password") });
  if (!parsed.success) redirect("/reset-password?error=invalid");
  await enforceAuthRateLimit(parsed.data.userId, "auth-reset", 6, 900, "/reset-password");
  const appwrite = createAppwriteAccountClient();
  if (!appwrite) redirect("/reset-password?error=setup");
  try {
    await appwrite.account.updateRecovery(parsed.data.userId, parsed.data.secret, parsed.data.password);
  } catch { redirect("/reset-password?error=expired"); }
  redirect("/sign-in?reset=1");
}

export async function logoutAction() {
  const jar = await cookies();
  const secret = jar.get(SESSION_COOKIE)?.value;
  if (secret) {
    try { await createAppwriteAccountClient(secret)?.account.deleteSession("current"); } catch { /* Session may already be expired. */ }
  }
  jar.delete(SESSION_COOKIE);
  redirect("/sign-in");
}

export async function resendVerificationAction() {
  const user = await requireUser();
  if (!user) redirect("/sign-in");
  const jar = await cookies();
  const appwrite = createAppwriteAccountClient(jar.get(SESSION_COOKIE)?.value);
  if (!appwrite) redirect("/verify-email?error=setup");
  try { await appwrite.account.createVerification(`${appUrl().origin}/auth/verify`); }
  catch { redirect("/verify-email?error=send"); }
  redirect("/verify-email?sent=1");
}
