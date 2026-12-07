import { z } from "zod";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Date is invalid.");

export const transactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(50_000).default(1),
  pageSize: z.coerce.number().int().min(5).max(50).default(20),
  search: z.string().trim().max(100).default(""),
  accountId: z.string().min(1).max(64).optional(),
  direction: z.enum(["all", "in", "out"]).default("all"),
  status: z.enum(["all", "Received", "Processing", "Pending", "Successful", "Failed", "Reversed"]).default("all"),
  mode: z.enum(["all", "UPI", "IMPS", "NEFT", "RTGS", "QR payment", "Own transfer", "Bill pay", "RuPay"]).default("all"),
  dateFrom: dateSchema.optional(),
  dateTo: dateSchema.optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
}).strict().superRefine((value, context) => {
  if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo) {
    context.addIssue({ code: "custom", path: ["dateTo"], message: "Start date must be before end date." });
  }
});
