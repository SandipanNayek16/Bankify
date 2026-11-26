import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const mutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), id: z.string().min(1).max(120) }).strict(),
  z.object({ action: z.literal("read-all") }).strict(),
  z.object({ action: z.literal("delete"), id: z.string().min(1).max(120) }).strict(),
  z.object({ action: z.literal("delete-all") }).strict(),
]);

async function authorize(request: Request) {
  if (!isSameOriginRequest(request)) return { response: NextResponse.json({ error: "Invalid origin." }, { status: 403 }) };
  const user = await requireVerifiedUser();
  if (!user) return { response: NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 }) };
  const prisma = getPrisma();
  if (!prisma) return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) };
  try {
    if (!await consumePaymentRateLimit(user.id, 60, 60, "notification-write")) return { response: NextResponse.json({ error: "Too many changes. Try again shortly." }, { status: 429 }) };
  } catch { return { response: NextResponse.json({ error: "Notifications are unavailable." }, { status: 503 }) }; }
  return { user, prisma };
}

export async function PATCH(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await readJsonLimited(request, 2048); }
  catch { return NextResponse.json({ error: "Invalid or oversized request body." }, { status: 400 }); }
  const parsed = mutationSchema.safeParse(body);
  if (!parsed.success || (parsed.data.action !== "read" && parsed.data.action !== "read-all")) return NextResponse.json({ error: "Notification action is invalid." }, { status: 400 });
  const where = { userId: auth.user.id, ...(parsed.data.action === "read" ? { id: parsed.data.id } : {}), readAt: null };
  try {
    const result = await auth.prisma.notification.updateMany({ where, data: { readAt: new Date() } });
    if (parsed.data.action === "read" && result.count === 0) {
      const owned = await auth.prisma.notification.findFirst({ where: { id: parsed.data.id, userId: auth.user.id }, select: { id: true } });
      if (!owned) return NextResponse.json({ error: "Notification not found." }, { status: 404 });
    }
    return NextResponse.json({ updated: result.count });
  } catch { return NextResponse.json({ error: "Notification could not be updated." }, { status: 503 }); }
}

export async function DELETE(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  let body: unknown;
  try { body = await readJsonLimited(request, 2048); }
  catch { return NextResponse.json({ error: "Invalid or oversized request body." }, { status: 400 }); }
  const parsed = mutationSchema.safeParse(body);
  if (!parsed.success || (parsed.data.action !== "delete" && parsed.data.action !== "delete-all")) return NextResponse.json({ error: "Notification action is invalid." }, { status: 400 });
  try {
    const result = await auth.prisma.notification.deleteMany({ where: { userId: auth.user.id, ...(parsed.data.action === "delete" ? { id: parsed.data.id } : {}) } });
    if (parsed.data.action === "delete" && result.count === 0) return NextResponse.json({ error: "Notification not found." }, { status: 404 });
    return NextResponse.json({ deleted: result.count });
  } catch { return NextResponse.json({ error: "Notification could not be deleted." }, { status: 503 }); }
}
