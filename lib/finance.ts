import type { DemoTransaction } from "@/lib/demo-bank";

const IST = "Asia/Kolkata";

export function isInternalTransfer(txn: DemoTransaction) {
  return txn.mode === "Own transfer" || txn.category === "Internal transfer" || txn.category === "Opening balance";
}

export function istMonthKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}`;
}

export function previousIstMonthKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit" }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return istMonthKey(new Date(Date.UTC(year, month - 2, 15, 12)));
}

export function isCurrentIstMonth(isoDate: string, now = new Date()) {
  const date = new Date(isoDate);
  return Number.isFinite(date.getTime()) && istMonthKey(date) === istMonthKey(now);
}

export function calculateSIP(monthlyRupees: number, annualPercent: number, years: number) {
  const months = Math.floor(years * 12);
  if (monthlyRupees <= 0 || months <= 0 || annualPercent < 0) return 0;
  const monthlyRate = annualPercent / 1200;
  return monthlyRate === 0
    ? monthlyRupees * months
    : monthlyRupees * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
}

export function calculateFD(principalRupees: number, annualPercent: number, years: number, compoundsPerYear = 4) {
  if (principalRupees <= 0 || years < 0 || annualPercent < 0 || compoundsPerYear <= 0) return 0;
  return principalRupees * Math.pow(1 + annualPercent / 100 / compoundsPerYear, compoundsPerYear * years);
}

export function calculateRD(monthlyRupees: number, annualPercent: number, years: number, compoundsPerYear = 4) {
  const months = Math.floor(years * 12);
  if (monthlyRupees <= 0 || months <= 0 || months > 1200 || annualPercent < 0 || compoundsPerYear <= 0) return 0;
  const monthlyRate = Math.pow(1 + annualPercent / 100 / compoundsPerYear, compoundsPerYear / 12) - 1;
  return monthlyRate === 0
    ? monthlyRupees * months
    : monthlyRupees * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
}

export function csvCell(value: unknown) {
  const raw = String(value ?? "");
  const numericValue = (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value));
  const safe = !numericValue && /^[\s\u0000-\u001f]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function greetingFor(name: string, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: IST }).format(now));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = name.trim().split(/\s+/)[0] || "there";
  return `${greeting}, ${firstName}`;
}
