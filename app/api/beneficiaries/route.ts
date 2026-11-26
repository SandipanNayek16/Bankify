import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireVerifiedUser } from "@/lib/auth";
import { validateUPI } from "@/lib/demo-bank";
import { getPrisma } from "@/lib/prisma";
import { isSameOriginRequest, readJsonLimited } from "@/lib/server/http";
import { consumePaymentRateLimit } from "@/lib/server/rate-limit";

const detailsSchema = z.object({ name: z.string().trim().min(2).max(60), upiId: z.string().trim().min(3).max(64) }).strict();
const createSchema = detailsSchema;
const updateSchema = detailsSchema.extend({ id: z.string().min(1).max(64) });
const deleteSchema = z.object({ id: z.string().min(1).max(64) }).strict();

async function authorize(request: Request) {
  if (!isSameOriginRequest(request)) return { response: NextResponse.json({ error: "Invalid origin." }, { status: 403 }) };
  const user = await requireVerifiedUser();
  if (!user) return { response: NextResponse.json({ error: "Verified sign-in is required." }, { status: 401 }) };
  try {
    if (!await consumePaymentRateLimit(user.id, 20, 60, "beneficiary")) return { response: NextResponse.json({ error: "Too many changes. Try again shortly." }, { status: 429 }) };
  } catch { return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) }; }
  const prisma = getPrisma();
  if (!prisma) return { response: NextResponse.json({ error: "PostgreSQL is not configured." }, { status: 503 }) };
  return { user, prisma };
}

async function readBody(request: Request) {
  try { return { value: await readJsonLimited(request, 4096) }; }
  catch (error) { return { response: NextResponse.json({ error: "Invalid or oversized request." }, { status: error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400 }) }; }
}

function validUpi(upiId: string) { return validateUPI(upiId); }

export async function POST(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = createSchema.safeParse(body.value);
  if (!parsed.success || !validUpi(parsed.data?.upiId ?? "")) return NextResponse.json({ error: "Enter a name and a valid UPI ID." }, { status: 400 });
  try {
    const beneficiary = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      const duplicate = await tx.beneficiary.findFirst({ where: { userId: auth.user.id, upiId: { equals: parsed.data.upiId, mode: "insensitive" } } });
      if (duplicate) throw new Error("BENEFICIARY_EXISTS");
      return tx.beneficiary.create({ data: { userId: auth.user.id, name: parsed.data.name, upiId: parsed.data.upiId } });
    });
    return NextResponse.json({ beneficiary: { id: beneficiary.id, name: beneficiary.name, upiId: beneficiary.upiId } }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "BENEFICIARY_EXISTS") return NextResponse.json({ error: "A beneficiary with this UPI ID already exists." }, { status: 409 });
    return NextResponse.json({ error: "Could not save this beneficiary." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = updateSchema.safeParse(body.value);
  if (!parsed.success || !validUpi(parsed.data?.upiId ?? "")) return NextResponse.json({ error: "Enter a name and a valid UPI ID." }, { status: 400 });
  try {
    const beneficiary = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      const owned = await tx.beneficiary.findFirst({ where: { id: parsed.data.id, userId: auth.user.id } });
      if (!owned) throw new Error("BENEFICIARY_NOT_FOUND");
      const duplicate = await tx.beneficiary.findFirst({ where: { userId: auth.user.id, id: { not: owned.id }, upiId: { equals: parsed.data.upiId, mode: "insensitive" } } });
      if (duplicate) throw new Error("BENEFICIARY_EXISTS");
      return tx.beneficiary.update({ where: { id: owned.id }, data: { name: parsed.data.name, upiId: parsed.data.upiId } });
    });
    return NextResponse.json({ beneficiary: { id: beneficiary.id, name: beneficiary.name, upiId: beneficiary.upiId } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "BENEFICIARY_EXISTS") return NextResponse.json({ error: "A beneficiary with this UPI ID already exists." }, { status: 409 });
    if (code === "BENEFICIARY_NOT_FOUND") return NextResponse.json({ error: "Beneficiary not found." }, { status: 404 });
    return NextResponse.json({ error: "Could not update this beneficiary." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const auth = await authorize(request);
  if ("response" in auth) return auth.response;
  const body = await readBody(request);
  if ("response" in body) return body.response;
  const parsed = deleteSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Beneficiary identifier is invalid." }, { status: 400 });
  try {
    const result = await auth.prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${auth.user.id}, 0))`);
      return tx.beneficiary.deleteMany({ where: { id: parsed.data.id, userId: auth.user.id } });
    });
    if (result.count === 0) return NextResponse.json({ error: "Beneficiary not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch { return NextResponse.json({ error: "Could not delete this beneficiary." }, { status: 503 }); }
}
