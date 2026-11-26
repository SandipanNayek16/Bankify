import { z } from "zod";

const common = {
  idempotencyKey: z.string().uuid(),
  sourceAccountId: z.string().min(1).max(64),
  amountPaise: z.number().int().positive().max(10_000_000_000),
  recipient: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60).optional(),
  remarks: z.string().trim().max(80).optional(),
};

export const paymentRequestSchema = z.discriminatedUnion("mode", [
  z.object({ ...common, mode: z.literal("UPI"), upiId: z.string().trim().min(3).max(64) }).strict(),
  z.object({ ...common, mode: z.literal("QR payment"), upiId: z.string().trim().min(3).max(64) }).strict(),
  z.object({ ...common, mode: z.literal("IMPS"), accountNumber: z.string().regex(/^\d{9,18}$/), ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/) }).strict(),
  z.object({ ...common, mode: z.literal("NEFT"), accountNumber: z.string().regex(/^\d{9,18}$/), ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/) }).strict(),
  z.object({ ...common, mode: z.literal("RTGS"), accountNumber: z.string().regex(/^\d{9,18}$/), ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/) }).strict(),
  z.object({ ...common, mode: z.literal("Own transfer"), destinationAccountId: z.string().min(1).max(64) }).strict(),
  z.object({ ...common, mode: z.literal("Bill pay"), category: z.string().trim().min(1).max(60) }).strict(),
]);

export type PaymentRequestInput = z.infer<typeof paymentRequestSchema>;
