import { cookies } from "next/headers";
import { createAppwriteAccountClient } from "@/lib/appwrite.config";

export const SESSION_COOKIE = "bankify-appwrite-session";

export async function currentUser() {
  const jar = await cookies();
  const secret = jar.get(SESSION_COOKIE)?.value;
  if (!secret) return null;
  const appwrite = createAppwriteAccountClient(secret);
  if (!appwrite) return null;
  try {
    return await appwrite.account.get();
  } catch (error) {
    // Server Components cannot mutate response cookies. The browser clears an
    // expired session through the dedicated session route instead.
    if (isExpiredSession(error)) return null;
    throw error;
  }
}

function isExpiredSession(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && ((error as { code?: unknown }).code === 401 || (error as { code?: unknown }).code === 403));
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) return null;
  return { id: user.$id, email: user.email, name: user.name, emailVerified: user.emailVerification };
}

/** Use for every API that reads or mutates persistent financial workspace data. */
export async function requireVerifiedUser() {
  const user = await requireUser();
  return user?.emailVerified ? user : null;
}
