import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const fields = {
  name: z.string().trim().min(2).max(80),
  amountPaise: z.number().int().positive().max(10_000_000_000),
  frequency: z.enum(["Weekly", "Monthly", "Quarterly", "Yearly"]),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
};
const createSchema = z.object(fields).strict();
const updateSchema = z.object({ id: z.string().min(1).max(80), ...fields, active: z.boolean() }).strict();
const deleteSchema = z.object({ id: z.string().min(1).max(80) }).strict();

function parseDate(value: string) {
  const date = new Date(`${value}T00:00:00+05:30`);
  return Number.isFinite(date.getTime()) && new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date) === value ? date : null;
}

async function authorize(request: Request) {
  if (!isSameOriginRequest(request)) return { response: NextResponse.json({ error: "Invalid origin." }, { status: 403 }) };
  const user = await requireVerifiedUser();
  if (!user) return { response: NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 }) };
  try {
    if (!await consumePaymentRateLimit(user.id, 20, 60, "recurring-payment-write")) return { response: NextResponse.json({ error: "Too many changes. Try again shortly." }, { status: 429 }) };
  } catch { return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) }; }
  const prisma = getPrisma();
  if (!prisma) return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) };
  return { user, prisma };
}

async function readBody(request: Request) {
  try { return { value: await readJsonLimited(request, 4096) }; }
  catch (error) { return { response: NextResponse.json({ error: "Invalid or oversized request body." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }) }; }
}

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = createSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Recurring payment details are invalid." }, { status: 400 });
  const nextDueAt = parseDate(parsed.data.nextDueDate);
  if (!nextDueAt) return NextResponse.json({ error: "Due date must be a valid calendar date." }, { status: 400 });
  try {
    const item = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      return tx.recurringPayment.create({ data: { userId: auth.user.id, name: parsed.data.name, amountPaise: BigInt(parsed.data.amountPaise), frequency: parsed.data.frequency, nextDueAt, active: true } });
    });
    return NextResponse.json({ recurringPayment: { id: item.id, name: item.name, amountPaise: Number(item.amountPaise), frequency: item.frequency, nextDueAt: item.nextDueAt.toISOString(), active: item.active } }, { status: 201 });
  } catch { return NextResponse.json({ error: "Recurring payment could not be saved." }, { status: 503 }); }
}

export async function PATCH(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = updateSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Recurring payment details are invalid." }, { status: 400 });
  const nextDueAt = parseDate(parsed.data.nextDueDate);
  if (!nextDueAt) return NextResponse.json({ error: "Due date must be a valid calendar date." }, { status: 400 });
  try {
    const item = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      const owned = await tx.recurringPayment.findFirst({ where: { id: parsed.data.id, userId: auth.user.id } });
      if (!owned) throw new Error("RECURRING_NOT_FOUND");
      return tx.recurringPayment.update({ where: { id: owned.id }, data: { name: parsed.data.name, amountPaise: BigInt(parsed.data.amountPaise), frequency: parsed.data.frequency, nextDueAt, active: parsed.data.active } });
    });
    return NextResponse.json({ recurringPayment: { id: item.id, name: item.name, amountPaise: Number(item.amountPaise), frequency: item.frequency, nextDueAt: item.nextDueAt.toISOString(), active: item.active } });
  } catch (error) {
    if (error instanceof Error && error.message === "RECURRING_NOT_FOUND") return NextResponse.json({ error: "Recurring payment not found." }, { status: 404 });
    return NextResponse.json({ error: "Recurring payment could not be updated." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = deleteSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Recurring payment identifier is invalid." }, { status: 400 });
  try {
    const result = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      return tx.recurringPayment.deleteMany({ where: { id: parsed.data.id, userId: auth.user.id } });
    });
    if (result.count === 0) return NextResponse.json({ error: "Recurring payment not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch { return NextResponse.json({ error: "Recurring payment could not be deleted." }, { status: 503 }); }
}
