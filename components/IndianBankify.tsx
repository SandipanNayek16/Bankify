"use client";

import { memo, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Building2,
  Check, ChevronDown, CircleHelp, CreditCard, Download, Home, IndianRupee, LoaderCircle,
  Landmark, LayoutGrid, LogOut, Menu, Moon, MoreHorizontal, Pencil, Plus, Search,
  Settings, ShieldCheck, Sparkles, Sun, Target, Trash2, TrendingDown, TrendingUp,
  X,
} from "lucide-react";
import {
  BANK_DIRECTORY, createDemoState, DEMO_STORAGE_KEY, DemoAccount, DemoState,
  DemoTransaction, formatINR, makeReference, parseDemoState, validateIFSC, validateUPI,
} from "@/lib/demo-bank";
import { calculateFD, calculateRD, calculateSIP, csvCell, greetingFor, isCurrentIstMonth, isInternalTransfer, istMonthKey, previousIstMonthKey } from "@/lib/finance";
import { MockBankingProvider, MockPaymentProvider, type PaymentResult } from "@/lib/providers";
import { logoutAction } from "@/app/(auth)/actions";
import AmbientBackdrop from "@/components/AmbientBackdrop";
import BankLogo from "@/components/BankLogo";
import BudgetManager from "@/components/budgets/BudgetManager";
import SavingsGoalManager from "@/components/budgets/SavingsGoalManager";
import RecurringPaymentsManager from "@/components/payments/RecurringPaymentsManager";
import NotificationCenter from "@/components/notifications/NotificationCenter";
import DemoQrTools from "@/components/payments/DemoQrTools";
import TrustCenter from "@/components/settings/TrustCenter";

const NAV = [
  { title: "Overview", route: "/", icon: Home },
  { title: "My accounts", route: "/my-banks", icon: Landmark },
  { title: "Transactions", route: "/transaction-history", icon: Activity },
  { title: "Payments", route: "/payment-transfer", icon: ArrowLeftRight },
  { title: "Budgets & goals", route: "/budgets", icon: Target },
  { title: "Calculators", route: "/calculators", icon: LayoutGrid },
  { title: "Trust center", route: "/trust-center", icon: ShieldCheck },
  { title: "Settings", route: "/settings", icon: Settings },
];
const money = (rupees: string) => {
  const value = rupees.trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
};

const AnimatedINR = memo(function AnimatedINR({ valuePaise, active = true, className }: { valuePaise: number; active?: boolean; className?: string }) {
  const [displayedPaise, setDisplayedPaise] = useState(0);
  const displayedRef = useRef(0);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let startedAt = 0;
    const from = displayedRef.current;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reducedMotion ? 0 : 620;
    const tick = (now: number) => {
      if (!startedAt) startedAt = now;
      const progress = duration === 0 ? 1 : Math.min(1, (now - startedAt) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const next = progress === 1 ? valuePaise : Math.round(from + (valuePaise - from) * eased);
      displayedRef.current = next;
      setDisplayedPaise(next);
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [active, valuePaise]);

  return <span className={className} aria-label={active ? formatINR(valuePaise) : "Balance loading"}>{active ? formatINR(displayedPaise) : "₹—"}</span>;
});

async function getSessionIntentKey(scope: string, intent: Record<string, unknown>) {
  const bytes = new TextEncoder().encode(JSON.stringify(intent));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  const storageKey = `bankify-idempotency:${scope}:${fingerprint}`;
  const key = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
  sessionStorage.setItem(storageKey, key);
  return { key, storageKey };
}

export default function IndianBankify() {
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<DemoState>(() => createDemoState());
  const [ready, setReady] = useState(false);
  const hasRevealedWorkspace = useRef(false);
  const [workspaceError, setWorkspaceError] = useState("");
  const [dataKey, setDataKey] = useState<string | null>(null);
  const [sessionUser, setSessionUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const pendingPaymentKey = useRef("");
  const confirmationResolver = useRef<((confirmed: boolean) => void) | null>(null);
  const [modal, setModal] = useState<"bank" | "beneficiary" | "receipt" | null>(null);
  const [selectedTxn, setSelectedTxn] = useState<DemoTransaction | null>(null);
  const [bankSearch, setBankSearch] = useState("");
  const [bankCategory, setBankCategory] = useState("All banks");
  const [toast, setToast] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [beneficiaryBusy, setBeneficiaryBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; confirmLabel: string } | null>(null);
  const [workspaceRefreshError, setWorkspaceRefreshError] = useState(false);
  const [txSearch, setTxSearch] = useState("");
  const [txFilter, setTxFilter] = useState("All activity");
  const [txStatus, setTxStatus] = useState("All statuses");
  const [txMode, setTxMode] = useState("All methods");
  const [txAccount, setTxAccount] = useState("All accounts");
  const [txDateFrom, setTxDateFrom] = useState("");
  const [txDateTo, setTxDateTo] = useState("");
  const [txSort, setTxSort] = useState("Newest first");
  const [transactionPage, setTransactionPage] = useState(1);
  const [serverTransactionRows, setServerTransactionRows] = useState<DemoTransaction[]>([]);
  const [serverTransactionCount, setServerTransactionCount] = useState(0);
  const [serverTransactionPageCount, setServerTransactionPageCount] = useState(0);
  const [serverTransactionsBusy, setServerTransactionsBusy] = useState(false);
  const [serverTransactionsError, setServerTransactionsError] = useState("");
  const [transactionsRequestVersion, setTransactionsRequestVersion] = useState(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [payment, setPayment] = useState({ source: "", destination: "", mode: "UPI", recipient: "", upiId: "", accountNumber: "", ifsc: "", amount: "", note: "" });
  const [beneficiary, setBeneficiary] = useState({ name: "", upiId: "" });
  const [editingBeneficiaryId, setEditingBeneficiaryId] = useState<string | null>(null);
  const [calculator, setCalculator] = useState<CalculatorSettings>({ kind: "SIP", amount: "5000", rate: "12", years: "10", principal: "1000000", emiRate: "9", emiMonths: "120" });

  useEffect(() => {
    let active = true;
    async function loadWorkspace() {
      let namespace = "";
      let backendWorkspaceLoaded = false;
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not verify the current session.");
        const result = await response.json() as { user?: { id: string; email: string; name: string; emailVerified?: boolean } | null };
        if (result.user?.id) {
          namespace = `user-${encodeURIComponent(result.user.id)}`;
          if (active) setSessionUser(result.user);
          const workspaceResponse = await fetch("/api/workspace", { cache: "no-store" });
          if (!workspaceResponse.ok) throw new Error(workspaceResponse.status === 401 ? "Verify your email to open your persistent workspace." : "Your PostgreSQL workspace could not be loaded.");
          const serverState: unknown = await workspaceResponse.json();
          const parsedServerState = parseDemoState(JSON.stringify(serverState));
          if (!parsedServerState) throw new Error("The server returned invalid workspace data.");
          if (active) { setData(parsedServerState); backendWorkspaceLoaded = true; }
        }
      } catch (error) {
        if (active) setWorkspaceError(error instanceof Error ? error.message : "Could not load your workspace.");
      }
      if (namespace.startsWith("user-") && !backendWorkspaceLoaded) {
        if (active) setReady(true);
        return;
      }
      if (!namespace) {
        let sessionId = sessionStorage.getItem("bankify-demo-session");
        if (!sessionId) { sessionId = crypto.randomUUID(); sessionStorage.setItem("bankify-demo-session", sessionId); }
        namespace = `demo-${sessionId}`;
      }
      const key = `${DEMO_STORAGE_KEY}-${namespace}`;
      try {
        const parsed = backendWorkspaceLoaded ? null : parseDemoState(localStorage.getItem(key));
        if (parsed && active) {
          // Restore only after hydration to avoid a server/client localStorage mismatch.
          setData(parsed);
        }
      } catch { /* A malformed save is replaced with sample data. */ }
      if (active) { setDataKey(key); setReady(true); }
    }
    void loadWorkspace();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready || !dataKey) return;
    if (!sessionUser) localStorage.setItem(dataKey, JSON.stringify(data));
    document.documentElement.dataset.theme = data.theme;
  }, [data, dataKey, ready, sessionUser]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!sessionUser || pathname !== "/transaction-history" || txSort === "Largest first") return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setServerTransactionsBusy(true);
      setServerTransactionsError("");
      const query = new URLSearchParams({
        page: String(transactionPage), pageSize: "20", search: txSearch.trim(),
        direction: txFilter === "Money in" ? "in" : txFilter === "Money out" ? "out" : "all",
        status: txStatus === "All statuses" ? "all" : txStatus,
        mode: txMode === "All methods" ? "all" : txMode,
        sort: txSort === "Oldest first" ? "oldest" : txSort === "Largest first" ? "largest" : "newest",
      });
      if (txAccount !== "All accounts") query.set("accountId", txAccount);
      if (txDateFrom) query.set("dateFrom", txDateFrom);
      if (txDateTo) query.set("dateTo", txDateTo);
      try {
        const response = await fetch(`/api/transactions?${query}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json() as { error?: string; rows?: DemoTransaction[]; total?: number; pageCount?: number };
        if (!response.ok || !Array.isArray(result.rows)) throw new Error(result.error ?? "Transactions could not be loaded.");
        setServerTransactionRows(result.rows);
        setServerTransactionCount(result.total ?? 0);
        setServerTransactionPageCount(result.pageCount ?? 0);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setServerTransactionsError(error instanceof Error ? error.message : "Transactions could not be loaded.");
      } finally {
        if (!controller.signal.aborted) setServerTransactionsBusy(false);
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [sessionUser, pathname, transactionPage, txSearch, txFilter, txStatus, txMode, txAccount, txDateFrom, txDateTo, txSort, transactionsRequestVersion]);

  useEffect(() => {
    if (!ready || hasRevealedWorkspace.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scrollRoot = document.querySelector<HTMLElement>(".page-scroll");
    const targets = Array.from(document.querySelectorAll<HTMLElement>(
      ".page-wrap .panel, .page-wrap .stat-card, .page-wrap .bank-card-new, .page-wrap .feature-strip",
    ));
    if (!targets.length) return;
    hasRevealedWorkspace.current = true;

    targets.forEach((target, index) => {
      target.classList.add("motion-reveal");
      target.style.setProperty("--motion-delay", `${Math.min(index % 4, 3) * 55}ms`);
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("motion-visible");
        observer.unobserve(entry.target);
      });
    }, { root: scrollRoot, threshold: 0.08, rootMargin: "0px 0px -5% 0px" });

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [ready]);

  if (!ready) return <div className="app-shell"><div className="app-loading" role="status" aria-live="polite"><div className="loading-mark">₹</div><span>Loading your finance workspace…</span></div></div>;
  if (workspaceError) return <main className="workspace-error" role="alert"><div className="loading-mark">₹</div><h1>Workspace unavailable</h1><p>{workspaceError}</p><button type="button" className="button button-primary" onClick={() => window.location.reload()}>Retry workspace load</button><form action={logoutAction}><button className="text-button" type="submit">Sign out</button></form></main>;

  const totalPaise = data.accounts.reduce((total, account) => total + account.balancePaise, 0);
  const monthTransactions = data.transactions.filter((txn) => isCurrentIstMonth(txn.createdAt) && txn.status === "Successful");
  const previousMonthKey = previousIstMonthKey();
  const previousMonthTransactions = data.transactions.filter((txn) => txn.status === "Successful" && istMonthKey(new Date(txn.createdAt)) === previousMonthKey);
  const externalTransactions = monthTransactions.filter((txn) => !isInternalTransfer(txn));
  const income = externalTransactions.filter((txn) => txn.amountPaise > 0).reduce((sum, txn) => sum + txn.amountPaise, 0);
  const expenses = externalTransactions.filter((txn) => txn.amountPaise < 0).reduce((sum, txn) => sum + Math.abs(txn.amountPaise), 0);
  const expenseByCategory = new Map<string, number>();
  for (const txn of externalTransactions) if (txn.amountPaise < 0) expenseByCategory.set(txn.category, (expenseByCategory.get(txn.category) ?? 0) + Math.abs(txn.amountPaise));
  const categoryNames = [...new Set([...data.budgets.map((budget) => budget.category), ...expenseByCategory.keys()])];
  const monthlySpendByCategory = categoryNames.map((category) => ({ category, limitPaise: data.budgets.find((budget) => budget.category === category)?.limitPaise ?? 0, usedPaise: expenseByCategory.get(category) ?? 0 }));
  const previousMonthSpend = previousMonthTransactions.filter((txn) => !isInternalTransfer(txn) && txn.amountPaise < 0).reduce((sum, txn) => sum + Math.abs(txn.amountPaise), 0);
  const topSpendingCategory = [...expenseByCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  const spendingChange = previousMonthSpend > 0 ? Math.round((expenses - previousMonthSpend) / previousMonthSpend * 100) : null;
  const filteredTransactions = data.transactions.filter((txn) => {
    const matchesSearch = `${txn.merchant} ${txn.category} ${txn.mode} ${txn.reference}`.toLowerCase().includes(txSearch.toLowerCase());
    const matchesFilter = txFilter === "All activity" || (txFilter === "Money in" ? txn.amountPaise > 0 : txn.amountPaise < 0);
    const matchesStatus = txStatus === "All statuses" || txn.status === txStatus;
    const matchesMode = txMode === "All methods" || txn.mode === txMode;
    const matchesAccount = txAccount === "All accounts" || txn.accountId === txAccount;
    const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(txn.createdAt));
    const matchesDate = (!txDateFrom || dateKey >= txDateFrom) && (!txDateTo || dateKey <= txDateTo);
    return matchesSearch && matchesFilter && matchesStatus && matchesMode && matchesAccount && matchesDate;
  }).sort((a, b) => txSort === "Oldest first" ? a.createdAt.localeCompare(b.createdAt) : txSort === "Largest first" ? Math.abs(b.amountPaise) - Math.abs(a.amountPaise) : b.createdAt.localeCompare(a.createdAt));

  function notify(message: string) { setToast(message); }
  function askForConfirmation(title: string, message: string, confirmLabel = "Confirm") {
    if (confirmationResolver.current) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => { confirmationResolver.current = resolve; setConfirmation({ title, message, confirmLabel }); });
  }
  function resolveConfirmation(confirmed: boolean) {
    setConfirmation(null);
    confirmationResolver.current?.(confirmed);
    confirmationResolver.current = null;
  }
  function update(next: DemoState) { setData(next); }
  async function updateNotification(action: "read" | "read-all" | "delete" | "delete-all", id?: string) {
    if (sessionUser) {
      try {
        const response = await fetch("/api/notifications", { method: action.startsWith("read") ? "PATCH" : "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...(id ? { id } : {}) }) });
        if (!response.ok) throw new Error("Notification could not be updated.");
      } catch (error) { notify(error instanceof Error ? error.message : "Notification could not be updated."); return; }
    }
    const now = new Date().toISOString();
    setData((current) => ({ ...current, notifications: action === "delete-all" ? [] : action === "delete" ? current.notifications.filter((item) => item.id !== id) : current.notifications.map((item) => (!id || item.id === id) && !item.readAt ? { ...item, readAt: now } : item) }));
  }
  async function refreshWorkspace() {
    const response = await fetch("/api/workspace", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not reload the persistent workspace.");
    const parsed = parseDemoState(JSON.stringify(await response.json()));
    if (!parsed) throw new Error("The server returned invalid workspace data.");
    setData(parsed);
    return parsed;
  }
  async function resetDemo() {
    if (!await askForConfirmation("Reset demo workspace?", "This permanently removes the simulated accounts, transactions, budgets, beneficiaries and goals in this workspace.", "Reset workspace")) return;
    if (sessionUser) {
      try {
        const response = await fetch("/api/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reset-demo-workspace" }) });
        const resetState = parseDemoState(JSON.stringify(await response.json()));
        if (!response.ok || !resetState) throw new Error("The server could not reset this demo workspace.");
        setData(resetState); setModal(null); notify("Server demo workspace reset to sample data");
      } catch (error) { notify(error instanceof Error ? error.message : "Could not reset the workspace."); }
      return;
    }
    const fresh = createDemoState();
    update(fresh);
    setModal(null);
    notify("Demo workspace reset to sample data");
  }
  async function connectBank(bankId: string) {
    if (sessionUser) {
      try {
        const response = await fetch("/api/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bankId, accountType: "Savings" }) });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not add this simulated account.");
        await refreshWorkspace();
      } catch (error) { notify(error instanceof Error ? error.message : "Could not add this simulated account."); return; }
      setModal(null); notify("Simulated account saved to your server workspace"); return;
    }
    let account: DemoAccount;
    try { account = await new MockBankingProvider(data.accounts).connectBank(bankId); }
    catch (error) { notify(error instanceof Error ? error.message : "Could not add this demo bank"); return; }
    update({ ...data, accounts: [...data.accounts, account] });
    setModal(null);
    notify(`${account.bankName} added in demo mode`);
  }
  async function disconnectBank(accountId: string) {
    if (data.accounts.length <= 1) { notify("Keep at least one linked demo account"); return; }
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) { notify("Account was not found"); return; }
    if (sessionUser) {
      try {
        const response = await fetch("/api/accounts", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accountId }) });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not disconnect this account.");
        await refreshWorkspace();
        notify(`${account.bankName} disconnected`);
      } catch (error) { notify(error instanceof Error ? error.message : "Could not disconnect this account."); }
      return;
    }
    if (account.balancePaise !== 0) { notify("Move the demo balance out before disconnecting this account"); return; }
    update({ ...data, accounts: data.accounts.filter((item) => item.id !== accountId) });
    notify(`${account.bankName} disconnected`);
  }
  async function addBeneficiary(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!beneficiary.name.trim() || !validateUPI(beneficiary.upiId)) { notify("Enter a name and a valid UPI ID"); return; }
    const normalizedUpi = beneficiary.upiId.trim().toLowerCase();
    if (data.beneficiaries.some((item) => item.id !== editingBeneficiaryId && item.upiId.trim().toLowerCase() === normalizedUpi)) { notify("A beneficiary with this UPI ID already exists"); return; }
    setBeneficiaryBusy(true);
    if (sessionUser) {
      try {
        const response = await fetch("/api/beneficiaries", { method: editingBeneficiaryId ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(editingBeneficiaryId ? { id: editingBeneficiaryId } : {}), name: beneficiary.name.trim(), upiId: beneficiary.upiId.trim() }) });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not save this beneficiary.");
        await refreshWorkspace();
      } catch (error) { notify(error instanceof Error ? error.message : "Could not save this beneficiary."); setBeneficiaryBusy(false); return; }
      setBeneficiary({ name: "", upiId: "" }); setEditingBeneficiaryId(null); setModal(null); notify(editingBeneficiaryId ? "Beneficiary updated in your server workspace" : "Beneficiary saved to your server workspace"); setBeneficiaryBusy(false); return;
    }
    const nextBeneficiary = { id: editingBeneficiaryId ?? crypto.randomUUID(), name: beneficiary.name.trim(), upiId: beneficiary.upiId.trim() };
    update({ ...data, beneficiaries: editingBeneficiaryId ? data.beneficiaries.map((item) => item.id === editingBeneficiaryId ? nextBeneficiary : item) : [...data.beneficiaries, nextBeneficiary] });
    setBeneficiary({ name: "", upiId: "" }); setEditingBeneficiaryId(null); setModal(null); notify(editingBeneficiaryId ? "Beneficiary updated in this demo workspace" : "Beneficiary saved in this demo workspace"); setBeneficiaryBusy(false);
  }
  async function removeBeneficiary(id: string, name: string) {
    if (!await askForConfirmation("Delete beneficiary?", `Remove ${name} from your saved beneficiaries?`, "Delete beneficiary")) return;
    if (sessionUser) {
      try {
        const response = await fetch("/api/beneficiaries", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not delete this beneficiary.");
        await refreshWorkspace();
      } catch (error) { notify(error instanceof Error ? error.message : "Could not delete this beneficiary."); return; }
    } else update({ ...data, beneficiaries: data.beneficiaries.filter((item) => item.id !== id) });
    notify(`${name} removed from beneficiaries`);
  }
  async function submitServerPayment(mode: "UPI" | "IMPS" | "NEFT" | "RTGS" | "QR payment" | "Own transfer" | "Bill pay", amountPaise: number, recipient: string, destinationAccountId?: string, category?: string, sourceAccountId = payment.source) {
    setPaymentBusy(true);
    try {
      const modeFields = mode === "UPI" || mode === "QR payment"
        ? { upiId: payment.upiId.trim() }
        : mode === "IMPS" || mode === "NEFT" || mode === "RTGS"
          ? { accountNumber: payment.accountNumber.trim(), ifsc: payment.ifsc.trim().toUpperCase() }
          : mode === "Own transfer" ? { destinationAccountId } : { category: category ?? "Bills" };
      const intent = { sourceAccountId, amountPaise, mode, recipient, category, remarks: payment.note.trim(), ...modeFields };
      const idempotency = await getSessionIntentKey("payment", intent);
      const response = await fetch("/api/payments", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotencyKey: idempotency.key, sourceAccountId, amountPaise, mode, recipient, category, remarks: payment.note.trim() || undefined, ...modeFields }),
      });
      const result = await response.json() as { error?: string; transaction?: { id: string; reference: string; status: DemoTransaction["status"]; mode: string; description: string; createdAt: string } };
      if (!response.ok || !result.transaction) {
        if (response.status < 500) sessionStorage.removeItem(idempotency.storageKey);
        throw new Error(result.error ?? "Payment could not be completed.");
      }
      const transaction: DemoTransaction = { id: result.transaction.id, accountId: sourceAccountId, merchant: result.transaction.description, category: mode === "Own transfer" ? "Internal transfer" : category ?? "Transfer", mode: result.transaction.mode, amountPaise: -amountPaise, status: result.transaction.status, createdAt: result.transaction.createdAt, reference: result.transaction.reference, note: payment.note.trim() || undefined };
      setSelectedTxn(transaction);
      setModal("receipt");
      setPayment({ source: "", destination: "", mode: "UPI", recipient: "", upiId: "", accountNumber: "", ifsc: "", amount: "", note: "" });
      sessionStorage.removeItem(idempotency.storageKey);
      try { await refreshWorkspace(); }
      catch { setWorkspaceRefreshError(true); notify(`Payment ${transaction.reference} is confirmed. Retry the workspace refresh; the payment will not be repeated.`); return; }
      setWorkspaceRefreshError(false);
    } catch (error) { notify(error instanceof Error ? error.message : "Payment could not be completed."); }
    finally { setPaymentBusy(false); }
  }
  async function contributeToGoal(goalId: string, amountPaise: number) {
    const goal = data.savingsGoals.find((item) => item.id === goalId);
    if (!goal) { notify("Create a savings goal first"); return; }
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 10_000_000) { notify("Enter a contribution between ₹0.01 and ₹1,00,000"); return; }
    if (amountPaise > goal.targetPaise - goal.savedPaise) { notify("That amount is higher than the remaining goal balance"); return; }
    const source = data.accounts.find((account) => account.balancePaise >= amountPaise);
    if (!source) { notify("No linked account has enough balance for this contribution"); return; }
    if (sessionUser) {
      const idempotency = await getSessionIntentKey("goal-contribution", { goalId: goal.id, sourceAccountId: source.id, amountPaise });
      try {
        const response = await fetch("/api/goals/contributions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idempotencyKey: idempotency.key, goalId: goal.id, sourceAccountId: source.id, amountPaise }) });
        const result = await response.json() as { error?: string };
        if (!response.ok) {
          if (response.status < 500) sessionStorage.removeItem(idempotency.storageKey);
          throw new Error(result.error ?? "Savings contribution failed.");
        }
        sessionStorage.removeItem(idempotency.storageKey);
        try { await refreshWorkspace(); notify(`${formatINR(amountPaise)} added to ${goal.name}`); }
        catch { setWorkspaceRefreshError(true); notify("Contribution confirmed. Retry the workspace refresh; it will not repeat the contribution."); }
      } catch (error) { notify(error instanceof Error ? error.message : "Savings contribution failed."); }
      return;
    }
    const transaction: DemoTransaction = { id: crypto.randomUUID(), accountId: source.id, merchant: `Contribution to ${goal.name}`, category: "Internal transfer", mode: "Own transfer", amountPaise: -amountPaise, status: "Successful", createdAt: new Date().toISOString(), reference: makeReference() };
    update({ ...data, accounts: data.accounts.map((account) => account.id === source.id ? { ...account, balancePaise: account.balancePaise - amountPaise } : account), transactions: [transaction, ...data.transactions], savingsGoals: data.savingsGoals.map((item) => item.id === goal.id ? { ...item, savedPaise: item.savedPaise + amountPaise } : item) });
    notify(`${formatINR(amountPaise)} added to ${goal.name} in demo mode`);
  }
  async function saveGoal(input: { id?: string; name: string; targetPaise: number; targetDate?: string }) {
    if (sessionUser) {
      const response = await fetch("/api/goals", { method: input.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The savings goal could not be saved.");
      await refreshWorkspace();
    } else if (input.id) {
      update({ ...data, savingsGoals: data.savingsGoals.map((goal) => goal.id === input.id ? { ...goal, name: input.name.trim(), targetPaise: input.targetPaise, targetDate: input.targetDate } : goal) });
    } else {
      update({ ...data, savingsGoals: [...data.savingsGoals, { id: crypto.randomUUID(), name: input.name.trim(), targetPaise: input.targetPaise, savedPaise: 0, targetDate: input.targetDate }] });
    }
    notify(input.id ? "Savings goal updated" : "Savings goal created");
  }
  async function deleteGoal(id: string) {
    const goal = data.savingsGoals.find((item) => item.id === id);
    if (!goal) return;
    if (goal.savedPaise > 0) throw new Error("A goal with contributions cannot be deleted. Withdraw simulated savings first.");
    if (sessionUser) {
      const response = await fetch("/api/goals", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The savings goal could not be deleted.");
      await refreshWorkspace();
    } else update({ ...data, savingsGoals: data.savingsGoals.filter((item) => item.id !== id) });
    notify("Savings goal deleted");
  }
  async function saveRecurringPayment(input: { id?: string; name: string; amountPaise: number; frequency: DemoState["recurringPayments"][number]["frequency"]; nextDueAt: string; active?: boolean }) {
    if (sessionUser) {
      const nextDueDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(input.nextDueAt));
      const response = await fetch("/api/recurring-payments", { method: input.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, nextDueDate }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Recurring payment could not be saved.");
      await refreshWorkspace();
    } else if (input.id) {
      update({ ...data, recurringPayments: data.recurringPayments.map((item) => item.id === input.id ? { ...item, name: input.name, amountPaise: input.amountPaise, frequency: input.frequency, nextDueAt: input.nextDueAt, active: input.active ?? item.active } : item) });
    } else {
      update({ ...data, recurringPayments: [...data.recurringPayments, { ...input, id: crypto.randomUUID(), active: true }] });
    }
    notify(input.id ? "Recurring reminder updated" : "Recurring reminder added");
  }
  async function deleteRecurringPayment(id: string) {
    const item = data.recurringPayments.find((entry) => entry.id === id);
    if (!item) return;
    if (sessionUser) {
      const response = await fetch("/api/recurring-payments", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Recurring payment could not be deleted.");
      await refreshWorkspace();
    } else update({ ...data, recurringPayments: data.recurringPayments.filter((entry) => entry.id !== id) });
    notify(`${item.name} reminder deleted`);
  }
  async function saveBudget(category: string, limitPaise: number) {
    if (sessionUser) {
      const response = await fetch("/api/budgets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category, limitPaise }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The budget could not be saved.");
      await refreshWorkspace();
    } else {
      const budgets = [...data.budgets.filter((item) => item.category.toLowerCase() !== category.toLowerCase()), { category, limitPaise }];
      update({ ...data, budgets });
    }
    notify(`${category} budget saved for this month`);
  }
  async function deleteBudget(category: string) {
    if (sessionUser) {
      const response = await fetch("/api/budgets", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category }) });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The budget could not be deleted.");
      await refreshWorkspace();
    } else {
      update({ ...data, budgets: data.budgets.filter((item) => item.category.toLowerCase() !== category.toLowerCase()) });
    }
    notify(`${category} budget deleted`);
  }
  async function submitPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountPaise = money(payment.amount);
    const source = data.accounts.find((account) => account.id === payment.source);
    if (!source) { notify("Choose a source account"); return; }
    if (amountPaise === null || !Number.isSafeInteger(amountPaise) || amountPaise <= 0) { notify("Enter an amount greater than ₹0 with up to two decimal places"); return; }
    if (amountPaise > source.balancePaise) { notify("Insufficient demo balance for this transfer"); return; }
    if (payment.mode === "Own account transfer") {
      const destination = data.accounts.find((account) => account.id === payment.destination);
      if (!destination || destination.id === source.id) { notify("Choose a different linked account to receive the transfer"); return; }
      if (!await askForConfirmation("Confirm simulated transfer", `Transfer ${formatINR(amountPaise)} from ${source.bankName} to ${destination.bankName}? This only updates your simulated ledger.`, "Confirm transfer")) return;
      if (sessionUser) { await submitServerPayment("Own transfer", amountPaise, `Transfer to ${destination.bankName}`, destination.id); return; }
      const reference = makeReference();
      const createdAt = new Date().toISOString();
      const debit: DemoTransaction = { id: crypto.randomUUID(), accountId: source.id, merchant: `Transfer to ${destination.bankName}`, category: "Transfer", mode: "Own transfer", amountPaise: -amountPaise, status: "Successful", createdAt, reference, note: payment.note.trim() || undefined };
      const credit: DemoTransaction = { id: crypto.randomUUID(), accountId: destination.id, merchant: `Transfer from ${source.bankName}`, category: "Transfer", mode: "Own transfer", amountPaise, status: "Successful", createdAt, reference, note: payment.note.trim() || undefined };
      update({ ...data, accounts: data.accounts.map((account) => account.id === source.id ? { ...account, balancePaise: account.balancePaise - amountPaise } : account.id === destination.id ? { ...account, balancePaise: account.balancePaise + amountPaise } : account), transactions: [debit, credit, ...data.transactions] });
      setSelectedTxn(debit); setModal("receipt");
      setPayment({ source: "", destination: "", mode: "UPI", recipient: "", upiId: "", accountNumber: "", ifsc: "", amount: "", note: "" });
      return;
    }
    if ((payment.mode === "UPI" || payment.mode === "QR payment") && !validateUPI(payment.upiId)) { notify("Enter a valid UPI ID, such as name@bank"); return; }
    if (["IMPS", "NEFT", "RTGS"].includes(payment.mode) && (!/^\d{9,18}$/.test(payment.accountNumber) || !validateIFSC(payment.ifsc))) { notify("Check the account number and 11-character IFSC"); return; }
    if (payment.mode === "RTGS" && amountPaise < 20_000_000) { notify("RTGS demo transfers start at ₹2,00,000"); return; }
    if (!await askForConfirmation("Confirm simulated payment", `Pay ${formatINR(amountPaise)} using ${payment.mode}? This only updates your simulated ledger.`, "Confirm payment")) return;
    if (sessionUser) { await submitServerPayment(payment.mode as "UPI" | "IMPS" | "NEFT" | "RTGS" | "QR payment", amountPaise, payment.recipient.trim() || payment.upiId.trim() || "Demo transfer"); return; }
    let result: PaymentResult;
    setPaymentBusy(true);
    try {
      result = await new MockPaymentProvider().initiatePayment({
        idempotencyKey: pendingPaymentKey.current || (pendingPaymentKey.current = crypto.randomUUID()),
        sourceAccountId: source.id,
        recipient: payment.recipient.trim() || payment.upiId.trim() || "Demo transfer",
        amountPaise,
        mode: payment.mode as "UPI" | "IMPS" | "NEFT" | "RTGS" | "QR payment",
      }, data.accounts);
    } catch (error) { notify(error instanceof Error ? error.message : "Payment could not be simulated"); return; }
    finally { setPaymentBusy(false); }
    const txn = { ...result.transaction, note: payment.note.trim() || undefined };
    update({ ...data, accounts: data.accounts.map((account) => account.id === source.id ? { ...account, balancePaise: result.balancePaise } : account), transactions: [txn, ...data.transactions.filter((item) => item.id !== txn.id)] });
    pendingPaymentKey.current = "";
    setSelectedTxn(txn); setModal("receipt");
    setPayment({ source: "", destination: "", mode: "UPI", recipient: "", upiId: "", accountNumber: "", ifsc: "", amount: "", note: "" });
  }
  async function payBill(merchant: string, amount: number, category: string) {
    const source = data.accounts.find((account) => account.balancePaise >= amount);
    if (!source) { notify("No demo account has enough balance for this bill"); return; }
    if (sessionUser) {
      if (!await askForConfirmation("Confirm simulated bill payment", `Pay ${formatINR(amount)} to ${merchant}? This only updates your simulated ledger.`, "Pay bill")) return;
      setPayment({ ...payment, source: source.id });
      await submitServerPayment("Bill pay", amount, merchant, undefined, category, source.id);
      return;
    }
    const txn: DemoTransaction = { id: crypto.randomUUID(), accountId: source.id, merchant, category, mode: "Bill pay", amountPaise: -amount, status: "Successful", createdAt: new Date().toISOString(), reference: makeReference() };
    update({ ...data, accounts: data.accounts.map((account) => account.id === source.id ? { ...account, balancePaise: account.balancePaise - amount } : account), transactions: [txn, ...data.transactions] });
    notify(`${merchant} paid in demo mode`);
  }
  function downloadCSV() {
    const rows = [["Date", "Description", "Category", "Mode", "Status", "Amount (INR)", "Reference"], ...filteredTransactions.map((txn) => [new Date(txn.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }), txn.merchant, txn.category, txn.mode, txn.status, (txn.amountPaise / 100).toFixed(2), txn.reference])];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); link.download = "bankify-india-demo-statement.csv"; link.click(); URL.revokeObjectURL(link.href);
  }
  async function downloadPDF() {
    setPdfBusy(true);
    try {
      const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
      const document = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
      const dateKey = (value: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
      const today = dateKey(new Date().toISOString());
      const start = txDateFrom || data.transactions.reduce((earliest, txn) => dateKey(txn.createdAt) < earliest ? dateKey(txn.createdAt) : earliest, today);
      const end = txDateTo || today;
      if (start > end) { notify("Choose a statement start date on or before the end date."); return; }
      const statementRows = data.transactions.filter((txn) => { const day = dateKey(txn.createdAt); return day >= start && day <= end; }).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const amountAfterEnd = (accountId: string) => data.transactions.filter((txn) => txn.accountId === accountId && dateKey(txn.createdAt) > end).reduce((sum, txn) => sum + txn.amountPaise, 0);
      const amountInPeriod = (accountId: string) => statementRows.filter((txn) => txn.accountId === accountId).reduce((sum, txn) => sum + txn.amountPaise, 0);
      const rupees = (paise: number) => `${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} INR`;
      document.setFont("helvetica", "bold"); document.setFontSize(18); document.setTextColor(22, 86, 69); document.text("Bankify India — Simulated statement", 40, 48);
      document.setFont("helvetica", "normal"); document.setFontSize(10); document.setTextColor(80, 91, 105); document.text(`Statement period: ${start} to ${end} (Asia/Kolkata)`, 40, 68); document.text(`Generated: ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date())}`, 40, 84);
      let summaryY = 108;
      for (const account of data.accounts) {
        const closing = account.balancePaise - amountAfterEnd(account.id);
        const opening = closing - amountInPeriod(account.id);
        document.setFont("helvetica", "bold"); document.setTextColor(31, 46, 63); document.text(`${account.bankName} ${account.accountType} ···· ${account.mask}`, 40, summaryY);
        document.setFont("helvetica", "normal"); document.text(`Opening: ${rupees(opening)}     Closing: ${rupees(closing)}`, 370, summaryY);
        summaryY += 18;
      }
      autoTable(document, {
        startY: summaryY + 6,
        head: [["Date (IST)", "Account", "Description", "Category", "Method", "Status", "Amount", "Reference"]],
        body: statementRows.map((txn) => [new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(txn.createdAt)), `${data.accounts.find((account) => account.id === txn.accountId)?.bankName ?? "Account"} ···· ${data.accounts.find((account) => account.id === txn.accountId)?.mask ?? ""}`, txn.merchant, txn.category, txn.mode, txn.status, `${txn.amountPaise < 0 ? "−" : "+"}${rupees(Math.abs(txn.amountPaise))}`, txn.reference]),
        styles: { font: "helvetica", fontSize: 8, cellPadding: 5, overflow: "linebreak" },
        headStyles: { fillColor: [25, 114, 87] },
        alternateRowStyles: { fillColor: [246, 249, 247] },
        margin: { left: 40, right: 40, bottom: 42 },
      });
      const pages = document.getNumberOfPages();
      for (let page = 1; page <= pages; page++) {
        document.setPage(page); document.setTextColor(211, 88, 88); document.setFont("helvetica", "bold"); document.setFontSize(24);
        document.text("DEMO / SIMULATED — NOT A BANK STATEMENT", 420, 300, { angle: -24, align: "center" });
        document.setFontSize(8); document.text("No real banking data or money movement is represented.", 40, 570);
      }
      document.save(`bankify-india-demo-statement-${start}-to-${end}.pdf`);
    } catch {
      notify("The PDF statement could not be generated. Please try again.");
    } finally { setPdfBusy(false); }
  }

  const currentNav = NAV.find((item) => item.route === pathname)?.title ?? "Overview";
  const pageTitle = currentNav === "Overview" ? greetingFor(data.userName) : currentNav;
  const pageSub = currentNav === "Overview" ? "Here’s your money at a glance." : "Your personal finance, all in one place.";
  const recent = filteredTransactions.slice(0, pathname === "/transaction-history" ? 30 : 5);
  const useServerTransactionPage = Boolean(sessionUser && txSort !== "Largest first");
  const transactionRows = useServerTransactionPage ? serverTransactionRows : filteredTransactions.slice((transactionPage - 1) * 20, transactionPage * 20);
  const transactionTotal = useServerTransactionPage ? serverTransactionCount : filteredTransactions.length;
  const transactionPageCount = useServerTransactionPage ? serverTransactionPageCount : Math.ceil(filteredTransactions.length / 20);
  const bankCategories = [...new Set(BANK_DIRECTORY.map((bank) => bank.category))];
  const visibleBanks = BANK_DIRECTORY.filter((bank) => {
    const matchesSearch = `${bank.name} ${bank.category}`.toLowerCase().includes(bankSearch.trim().toLowerCase());
    return matchesSearch && (bankCategory === "All banks" || bank.category === bankCategory);
  });

  return <div className={`app-shell ${data.theme === "dark" ? "theme-dark" : ""}`}>
    <AmbientBackdrop />
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <div className="brand"><div className="brand-mark"><IndianRupee size={21} /></div><span>bankify<span className="brand-india">.in</span></span><button type="button" className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
      <div className="workspace-label">PERSONAL SPACE</div>
      <nav className="nav-list" aria-label="Main navigation">{NAV.map(({ title, route, icon: Icon }) => <button type="button" key={route} onClick={() => { router.push(route); setMobileOpen(false); }} className={`nav-item ${pathname === route ? "active" : ""}`}><Icon size={19} strokeWidth={1.8} /><span>{title}</span>{route === "/transaction-history" && <span className="nav-count">{data.transactions.length}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="safety-card"><div className="safety-icon"><ShieldCheck size={17} /></div><div><strong>Your data stays here</strong><span>{sessionUser ? "Demo data in PostgreSQL" : "Demo data stored in this browser"}</span></div></div><button type="button" className="profile-switch" onClick={() => router.push("/settings")}><span className="avatar">{data.userName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span><span className="profile-copy"><strong>{data.userName}</strong><small>Demo workspace</small></span><MoreHorizontal size={18} /></button></div>
    </aside>
    {mobileOpen && <button type="button" className="scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><button type="button" className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={21} /></button><div className="breadcrumb"><span>Personal space</span><span className="crumb-slash">/</span><strong>{currentNav}</strong></div><div className="top-actions"><span className="demo-pill"><span /> Demo mode</span>{sessionUser ? <form action={logoutAction}><button className="text-button" type="submit">Sign out</button></form> : <button type="button" className="text-button" onClick={() => router.push("/sign-in")}>Sign in</button>}<button type="button" className="icon-button theme-toggle" aria-label="Toggle theme" onClick={() => update({ ...data, theme: data.theme === "light" ? "dark" : "light" })}>{data.theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button><NotificationCenter notifications={data.notifications} onAction={updateNotification} /><span className="avatar avatar-small">{data.userName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</span></div></header>
      <div className="page-scroll"><div className="page-wrap" data-route={pathname}>
        <div className="page-heading"><div><div className="eyebrow">{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date()).toUpperCase()}</div><h1>{pageTitle}</h1><p>{pageSub}</p></div><button type="button" className="button button-primary" onClick={() => { setModal("bank"); setBankSearch(""); }}><Plus size={17} /> Link a bank</button></div>

        {pathname === "/" && <>
          <section className="overview-grid">
            <article className="balance-card"><div className="balance-top"><span>Total available balance <span className="info-dot" title="Synthetic demo balances">i</span></span><span className="live-indicator">● Updated just now</span></div><AnimatedINR valuePaise={totalPaise} active={ready} className="balance-amount animated-inr" /><div className="balance-bottom"><span><Landmark size={15} /> Across {data.accounts.length} linked accounts</span><span className="balance-note">All balances are simulated</span></div><div className="balance-glow" /><div className="balance-art" aria-hidden="true"><span className="balance-orbit balance-orbit-outer" /><span className="balance-orbit balance-orbit-inner" /><i className="balance-spark balance-spark-one" /><i className="balance-spark balance-spark-two" /><i className="balance-spark balance-spark-three" /></div></article>
            <div className="stat-card"><div className="stat-head"><span>Income this month</span><span className="stat-icon green"><ArrowDownLeft size={17} /></span></div><strong><AnimatedINR valuePaise={income} active={ready} className="animated-inr" /></strong><div className="stat-foot"><span className="trend-up"><TrendingUp size={14} /> Salary credited</span><span>In {monthTransactions.length} activity</span></div></div>
            <div className="stat-card"><div className="stat-head"><span>Spent this month</span><span className="stat-icon coral"><ArrowUpRight size={17} /></span></div><strong><AnimatedINR valuePaise={expenses} active={ready} className="animated-inr" /></strong><div className="stat-foot"><span className="trend-neutral"><TrendingDown size={14} /> Tracked spending</span><span>Across {data.budgets.length} budgets</span></div></div>
          </section>
          <section className="insights-strip" aria-label="Local spending insights"><div className="insights-icon"><Sparkles size={17} /></div><div><strong>This month’s spending insight</strong><span>{topSpendingCategory ? `${topSpendingCategory[0]} is your largest category at ${formatINR(topSpendingCategory[1])}.` : "Successful spending will appear here as activity is recorded."}</span></div><div className="insights-comparison"><strong>Month over month</strong><span>{spendingChange === null ? "No previous-month baseline yet." : `${Math.abs(spendingChange)}% ${spendingChange > 0 ? "higher" : spendingChange < 0 ? "lower" : "unchanged"} than last month.`}</span></div></section>
          <RecurringPaymentsManager items={data.recurringPayments} onSave={saveRecurringPayment} onDelete={deleteRecurringPayment} confirmDelete={(name) => askForConfirmation("Delete recurring reminder?", `Remove ${name} from recurring payment reminders? This does not cancel any real subscription.`, "Delete reminder")} />
          <section className="content-grid"><div className="panel accounts-panel"><div className="panel-head"><div><h2>Your accounts</h2><p>Balances across your connected banks</p></div><button type="button" className="text-button" onClick={() => router.push("/my-banks")}>View all <span>→</span></button></div><div className="account-list">{data.accounts.slice(0, 4).map((account) => <AccountRow key={account.id} account={account} />)}</div><button type="button" className="add-account-row" onClick={() => setModal("bank")}><span className="add-account-icon"><Plus size={17} /></span><span>Connect another bank</span><span className="add-chevron">→</span></button></div>
            <div className="panel spend-panel"><div className="panel-head"><div><h2>Spending overview</h2><p>Monthly spend by category</p></div><span className="period-pill">This month <ChevronDown size={13} /></span></div><div className="spend-total"><strong><AnimatedINR valuePaise={expenses} active={ready} className="animated-inr" /></strong><span>total outflow</span></div><div className="bar-chart" aria-label="Monthly spending by category">{monthlySpendByCategory.map((item, index) => <div className="bar-column" key={item.category}><div className="bar-track"><div className={`bar-fill bar-color-${index}`} style={{ height: `${Math.max(6, Math.min(100, item.limitPaise ? item.usedPaise / item.limitPaise * 100 : 0))}%` }} /></div><span>{item.category.split(" ")[0]}</span></div>)}</div><div className="chart-legend"><span><i className="legend-dot" /> Expenses</span><span>{monthTransactions.length} transactions</span></div></div></section>
          <section className="panel transactions-panel"><div className="panel-head"><div><h2>Recent activity</h2><p>Your latest account transactions</p></div><button type="button" className="text-button" onClick={() => router.push("/transaction-history")}>All transactions <span>→</span></button></div><TransactionTable rows={recent} accounts={data.accounts} onReceipt={(txn) => { setSelectedTxn(txn); setModal("receipt"); }} />{recent.length === 0 && <EmptyState title="No transactions found" detail="Try a different search or filter." />}</section>
          <section className="feature-strip"><div className="feature-icon"><Sparkles size={19} /></div><div><strong>A clearer picture of your money</strong><span>Your dashboard updates from activity recorded in this demo workspace.</span></div><button type="button" className="text-button" onClick={() => router.push("/budgets")}>Explore budgets →</button></section>
        </>}

        {pathname === "/my-banks" && <section className="panel accounts-page-panel"><div className="panel-head"><div><h2>Linked accounts <span className="heading-count">{data.accounts.length}</span></h2><p>{sessionUser ? "Synthetic accounts stored in your PostgreSQL workspace." : "Synthetic accounts stored in this browser."}</p></div><button type="button" className="button button-secondary" onClick={() => setModal("bank")}><Plus size={16} /> Add bank</button></div><div className="bank-cards-grid">{data.accounts.map((account) => <div className="bank-card-new" key={account.id} style={{ "--bank-accent": account.accent } as React.CSSProperties}><div className="bank-card-head"><div className="bank-logo" style={{ color: account.accent }}><BankLogo bankId={account.bankId} bankName={account.bankName} variant="card" /></div><button type="button" className="icon-button card-more" aria-label={`Disconnect ${account.bankName}`} onClick={() => disconnectBank(account.id)}><MoreHorizontal size={18} /></button></div><div className="bank-card-name">{account.bankName}</div><span className="account-type">{account.accountType} account</span><div className="bank-card-balance">{formatINR(account.balancePaise)}</div><div className="bank-card-foot"><span>•••• {account.mask}</span><span>{account.network}</span></div></div>)}</div></section>}

        {pathname === "/transaction-history" && <section className="panel transactions-page-panel"><div className="panel-head"><div><h2>All transactions</h2><p>Search, filter, and download your demo statement.</p></div><div className="statement-actions"><button type="button" className="button button-secondary" onClick={downloadCSV}><Download size={16} /> Export CSV</button><button type="button" className="button button-secondary" onClick={() => void downloadPDF()} disabled={pdfBusy}><Download size={16} /> {pdfBusy ? "Preparing PDF…" : "Export PDF"}</button></div></div><div className="transaction-toolbar transaction-filters"><label className="search-field"><Search size={17} /><input value={txSearch} onChange={(event) => { setTxSearch(event.target.value); setTransactionPage(1); }} placeholder="Search merchants, categories, references" /></label><select className="filter-select" value={txAccount} onChange={(event) => { setTxAccount(event.target.value); setTransactionPage(1); }} aria-label="Filter by account"><option>All accounts</option>{data.accounts.map((account) => <option key={account.id} value={account.id}>{account.bankName} ···· {account.mask}</option>)}</select><select className="filter-select" value={txFilter} onChange={(event) => { setTxFilter(event.target.value); setTransactionPage(1); }} aria-label="Filter by cash flow"><option>All activity</option><option>Money in</option><option>Money out</option></select><select className="filter-select" value={txMode} onChange={(event) => { setTxMode(event.target.value); setTransactionPage(1); }} aria-label="Filter by payment method"><option>All methods</option>{[...new Set(data.transactions.map((transaction) => transaction.mode))].map((mode) => <option key={mode}>{mode}</option>)}</select><select className="filter-select" value={txStatus} onChange={(event) => { setTxStatus(event.target.value); setTransactionPage(1); }} aria-label="Filter by status"><option>All statuses</option>{["Received", "Processing", "Pending", "Successful", "Failed", "Reversed"].map((status) => <option key={status}>{status}</option>)}</select><label className="date-filter">From<input type="date" value={txDateFrom} onChange={(event) => { setTxDateFrom(event.target.value); setTransactionPage(1); }} aria-label="From date" /></label><label className="date-filter">To<input type="date" value={txDateTo} onChange={(event) => { setTxDateTo(event.target.value); setTransactionPage(1); }} aria-label="To date" /></label><select className="filter-select" value={txSort} onChange={(event) => { setTxSort(event.target.value); setTransactionPage(1); }} aria-label="Sort transactions"><option>Newest first</option><option>Oldest first</option><option>Largest first</option></select></div><div className="transaction-count" role="status">Showing {transactionTotal} transaction{transactionTotal === 1 ? "" : "s"}{transactionPageCount > 0 ? ` · Page ${transactionPage} of ${transactionPageCount}` : ""}</div>{serverTransactionsError && <div className="inline-error" role="alert">{serverTransactionsError} <button type="button" className="text-button" onClick={() => setTransactionsRequestVersion((version) => version + 1)}>Retry</button></div>}{serverTransactionsBusy ? <div className="transaction-loading" role="status">Loading transaction page…</div> : transactionRows.length > 0 ? <TransactionTable rows={transactionRows} accounts={data.accounts} onReceipt={(txn) => { setSelectedTxn(txn); setModal("receipt"); }} /> : <EmptyState title="No transactions match" detail="Adjust your search, date range, or filters." />}<div className="transaction-pagination"><span>{sessionUser ? "Server-filtered results" : "Browser demo results"}</span><div><button type="button" className="button button-secondary" disabled={transactionPage <= 1 || serverTransactionsBusy} onClick={() => setTransactionPage((page) => Math.max(1, page - 1))}>Previous</button><button type="button" className="button button-secondary" disabled={transactionPageCount === 0 || transactionPage >= transactionPageCount || serverTransactionsBusy} onClick={() => setTransactionPage((page) => page + 1)}>Next</button></div></div></section>}

        {pathname === "/payment-transfer" && <section className="payment-layout"><div className="panel transfer-panel"><div className="panel-head"><div><h2>Make a payment</h2><p>Payments are simulated; no real money moves.</p></div><span className="secure-label"><ShieldCheck size={15} /> Secure demo</span></div><form className="transfer-form" onSubmit={submitPayment}><label className="field-label">Payment method<select value={payment.mode} onChange={(e) => setPayment({ ...payment, mode: e.target.value })}><option>UPI</option><option>IMPS</option><option>NEFT</option><option>RTGS</option><option>QR payment</option><option>Own account transfer</option></select></label><label className="field-label">Pay from<select required value={payment.source} onChange={(e) => setPayment({ ...payment, source: e.target.value })}><option value="">Choose a demo account</option>{data.accounts.map((account) => <option value={account.id} key={account.id}>{account.bankName} ···· {account.mask} — {formatINR(account.balancePaise)}</option>)}</select></label>{payment.mode === "Own account transfer" ? <label className="field-label">Transfer to<select required value={payment.destination} onChange={(e) => setPayment({ ...payment, destination: e.target.value })}><option value="">Choose another linked account</option>{data.accounts.filter((account) => account.id !== payment.source).map((account) => <option value={account.id} key={account.id}>{account.bankName} ···· {account.mask}</option>)}</select></label> : payment.mode === "UPI" || payment.mode === "QR payment" ? <><label className="field-label">Saved beneficiary<select value="" onChange={(event) => { const saved = data.beneficiaries.find((item) => item.id === event.target.value); if (saved) setPayment({ ...payment, upiId: saved.upiId, recipient: saved.name }); }}><option value="">Choose a saved contact</option>{data.beneficiaries.map((item) => <option value={item.id} key={item.id}>{item.name} · {item.upiId}</option>)}</select></label><label className="field-label">Recipient UPI ID<input required value={payment.upiId} onChange={(e) => setPayment({ ...payment, upiId: e.target.value })} placeholder="name@bank" autoComplete="off" /></label><label className="field-label">Recipient name <span className="optional">Optional</span><input value={payment.recipient} onChange={(e) => setPayment({ ...payment, recipient: e.target.value })} placeholder="Name shown in your receipt" autoComplete="off" /></label></> : <><label className="field-label">Recipient name<input required value={payment.recipient} onChange={(e) => setPayment({ ...payment, recipient: e.target.value })} placeholder="Account holder name" /></label><div className="form-two"><label className="field-label">Account number<input required inputMode="numeric" pattern="[0-9]{9,18}" value={payment.accountNumber} onChange={(e) => setPayment({ ...payment, accountNumber: e.target.value.replace(/\D/g, "").slice(0, 18) })} placeholder="9–18 digits" /></label><label className="field-label">IFSC code<input required maxLength={11} value={payment.ifsc} onChange={(e) => setPayment({ ...payment, ifsc: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })} placeholder="HDFC0001234" /></label></div><label className="field-label">Payment rail<select value={payment.mode} onChange={(e) => setPayment({ ...payment, mode: e.target.value })}><option>IMPS</option><option>NEFT</option><option>RTGS</option></select></label></>}{payment.mode === "QR payment" && <DemoQrTools initialUpiId={payment.upiId} initialRecipient={payment.recipient} initialAmount={payment.amount} onScanned={(qr) => { setPayment((current) => ({ ...current, upiId: qr.upiId, recipient: qr.recipient, ...(qr.amountPaise === undefined ? {} : { amount: (qr.amountPaise / 100).toFixed(2) }) })); notify("Demo QR details loaded. Review the recipient and amount before continuing."); }} />}<div className="form-two"><label className="field-label">Amount<input required inputMode="decimal" type="number" min="0.01" step="0.01" max="10000000" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} placeholder="0.00" /></label><label className="field-label">Note <span className="optional">Optional</span><input maxLength={80} value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} placeholder="What’s this for?" /></label></div><div className="demo-warning"><ShieldCheck size={17} /><span><strong>Demo only.</strong> No money moves, and no UPI PIN, password or OTP is collected.</span></div><button className="button button-primary submit-payment" type="submit" disabled={paymentBusy} aria-busy={paymentBusy}>{paymentBusy ? <><LoaderCircle className="payment-spinner" size={17} /><span>Recording simulated payment…</span></> : <><ArrowUpRight size={17} /><span>Review & simulate payment</span></>}</button></form></div>
          <aside className="payment-side"><div className="panel beneficiary-panel"><div className="panel-head"><div><h2>Beneficiaries</h2><p>{sessionUser ? "Saved to your server workspace" : "Saved in this browser"}</p></div><button type="button" className="icon-button" onClick={() => { setEditingBeneficiaryId(null); setBeneficiary({ name: "", upiId: "" }); setModal("beneficiary"); }} aria-label="Add beneficiary"><Plus size={18} /></button></div><div className="beneficiary-list">{data.beneficiaries.map((item) => <div className="beneficiary-row" key={item.id}><span className="avatar beneficiary-avatar">{item.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span><div className="beneficiary-copy"><strong>{item.name}</strong><small>{item.upiId}</small></div><button type="button" className="icon-button beneficiary-action" aria-label={`Edit ${item.name}`} onClick={() => { setEditingBeneficiaryId(item.id); setBeneficiary({ name: item.name, upiId: item.upiId }); setModal("beneficiary"); }}><Pencil size={14} /></button><button type="button" className="icon-button beneficiary-action" aria-label={`Delete ${item.name}`} onClick={() => void removeBeneficiary(item.id, item.name)}><Trash2 size={14} /></button><Check size={15} className="verified-check" /></div>)}</div></div><div className="panel bill-panel"><div className="panel-head"><div><h2>Quick bill pay</h2><p>Pick a sample bill to simulate</p></div></div>{[{ name: "Electricity", amount: 168500, category: "Bills", icon: "⚡" }, { name: "Mobile recharge", amount: 29900, category: "Bills", icon: "▯" }, { name: "Broadband", amount: 79900, category: "Bills", icon: "⌁" }, { name: "Gas", amount: 65000, category: "Bills", icon: "♨" }].map((bill) => <button type="button" className="bill-row" key={bill.name} onClick={() => payBill(bill.name, bill.amount, bill.category)}><span className="bill-symbol">{bill.icon}</span><span>{bill.name}</span><strong>{formatINR(bill.amount)}</strong><span className="bill-arrow">→</span></button>)}</div></aside></section>}

        {pathname === "/budgets" && <section className="content-grid budgets-layout"><BudgetManager spending={monthlySpendByCategory} onSave={saveBudget} onDelete={deleteBudget} confirmDelete={(category) => askForConfirmation("Delete monthly budget?", `Delete the ${category} budget for this month? This only removes the spending limit.`, "Delete budget")} /><SavingsGoalManager goals={data.savingsGoals} onContribute={contributeToGoal} onSave={saveGoal} onDelete={deleteGoal} confirmDelete={(name) => askForConfirmation("Delete savings goal?", `Delete ${name}? Goals with contributions must be withdrawn first.`, "Delete goal")} /></section>}

        {pathname === "/calculators" && <CalculatorPanel calculator={calculator} setCalculator={setCalculator} />}

        {pathname === "/trust-center" && <TrustCenter authenticated={Boolean(sessionUser)} email={sessionUser?.email} accounts={data.accounts.length} transactions={data.transactions.length} beneficiaries={data.beneficiaries.length} />}{pathname === "/settings" && <section className="settings-stack"><div className="panel settings-panel"><div className="panel-head"><div><h2>Demo preferences</h2><p>Manage this browser’s sample workspace.</p></div><Settings size={19} className="muted-icon" /></div><div className="settings-row"><div><strong>Display name</strong><small>{sessionUser ? "Saved to your server profile" : "Used only in this local demo"}</small></div><input className="settings-input" value={data.userName} maxLength={60} onChange={(e) => update({ ...data, userName: e.target.value.slice(0, 60) })} onBlur={(event) => { if (sessionUser) { const displayName = event.currentTarget.value; void fetch("/api/workspace", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName }) }).then((response) => { if (!response.ok) notify("Display name could not be saved to your server profile"); }).catch(() => notify("Display name could not be saved to your server profile")); } }} /></div><div className="settings-row"><div><strong>Appearance</strong><small>Choose a comfortable dashboard theme</small></div><button type="button" className="button button-secondary" onClick={() => update({ ...data, theme: data.theme === "light" ? "dark" : "light" })}>{data.theme === "light" ? <Moon size={16} /> : <Sun size={16} />}{data.theme === "light" ? "Dark mode" : "Light mode"}</button></div><div className="settings-row"><div><strong>Demo data</strong><small>Reset balances, transactions and beneficiaries to sample values</small></div><button type="button" className="button button-danger" onClick={resetDemo}><LogOut size={16} /> Reset workspace</button></div></div><div className="panel settings-panel"><div className="panel-head"><div><h2>Privacy & security</h2><p>How this portfolio demo handles your information.</p></div><ShieldCheck size={19} className="muted-icon" /></div><div className="privacy-list"><p><Check size={16} /> No real bank login, password, OTP, UPI PIN, Aadhaar or PAN is requested.</p><p><Check size={16} /> {sessionUser ? "Authenticated demo accounts and transactions persist in PostgreSQL." : "Sample data persists in this browser’s local storage only."}</p><p><Check size={16} /> {sessionUser ? "Payments update a simulated server ledger; no payment rail is called." : "Demo transfers update sample balances on this device; no payment rail is called."}</p><p><CircleHelp size={16} /> {sessionUser ? "The connected database contains demo records only; production banking is disabled." : "Demo mode uses local storage and has no authenticated server ledger."}</p></div></div></section>}
      </div><footer className="page-footer"><span>Bankify India · Portfolio demo</span><span>INR · en-IN · Asia/Kolkata</span></footer></div>
    </main>

    {modal && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}><div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button type="button" className="icon-button modal-close" onClick={() => setModal(null)} aria-label="Close"><X size={19} /></button>{modal === "bank" && <><div className="modal-icon"><Building2 size={20} /></div><h2 id="modal-title">Connect a demo bank</h2><p className="modal-description">Browse {BANK_DIRECTORY.length} RBI-linked banks across public, private, rural, local-area, payments, small-finance and foreign categories. Co-operative banks are listed separately by RBI and aren’t included here. This adds a simulated account; no bank login is involved.</p><label className="search-field bank-search"><Search size={17} /><input autoFocus value={bankSearch} onChange={(event) => setBankSearch(event.target.value)} placeholder="Search banks or categories" /></label><label className="bank-category-label">Bank category<select className="filter-select bank-category-filter" value={bankCategory} onChange={(event) => setBankCategory(event.target.value)}><option>All banks</option>{bankCategories.map((category) => <option key={category}>{category}</option>)}</select></label><div className="bank-picker-summary">Showing {visibleBanks.length} of {BANK_DIRECTORY.length} banks</div><div className="bank-picker">{visibleBanks.map((bank) => <button type="button" className="bank-picker-row" key={bank.id} onClick={() => connectBank(bank.id)}><span className="bank-picker-mark" style={{ color: bank.accent, "--bank-accent": bank.accent } as React.CSSProperties}><BankLogo bankId={bank.id} bankName={bank.name} /></span><span className="bank-picker-copy"><strong>{bank.name}</strong><small>{bank.category} · Add simulated account</small></span><Plus size={16} /></button>)}{visibleBanks.length === 0 && <EmptyState title="No banks found" detail="Try another name or bank category." />}</div><div className="modal-disclaimer"><ShieldCheck size={15} /> Demo connection only. No real account data is accessed.</div></>}{modal === "beneficiary" && <><div className="modal-icon"><CreditCard size={20} /></div><h2 id="modal-title">{editingBeneficiaryId ? "Edit beneficiary" : "Add a beneficiary"}</h2><p className="modal-description">Save a simulated UPI beneficiary to your workspace.</p><form className="transfer-form compact-form" onSubmit={addBeneficiary}><label className="field-label">Recipient name<input required maxLength={60} value={beneficiary.name} onChange={(e) => setBeneficiary({ ...beneficiary, name: e.target.value })} placeholder="Full name" /></label><label className="field-label">UPI ID<input required maxLength={64} value={beneficiary.upiId} onChange={(e) => setBeneficiary({ ...beneficiary, upiId: e.target.value })} placeholder="name@bank" /></label><button type="submit" className="button button-primary submit-payment" disabled={beneficiaryBusy}>{beneficiaryBusy ? "Saving…" : editingBeneficiaryId ? "Save changes" : "Save beneficiary"}</button></form></>}{modal === "receipt" && selectedTxn && <><div className="receipt-success"><Check size={25} /></div><h2 id="modal-title">Demo payment recorded</h2><p className="modal-description">This is a simulated receipt. No real money moved.</p><div className="receipt-amount">{formatINR(Math.abs(selectedTxn.amountPaise))}</div><div className="receipt-detail"><span>To</span><strong>{selectedTxn.merchant}</strong></div><div className="receipt-detail"><span>Payment mode</span><strong>{selectedTxn.mode}</strong></div><div className="receipt-detail"><span>Status</span><strong className="status-success">{selectedTxn.status}</strong></div><div className="receipt-detail"><span>Reference</span><strong>{selectedTxn.reference}</strong></div><div className="receipt-detail"><span>Date</span><strong>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(selectedTxn.createdAt))}</strong></div><button type="button" className="button button-primary submit-payment" onClick={() => setModal(null)}>Done</button></>}</div></div>}
    {workspaceRefreshError && <div className="workspace-refresh-banner" role="status">A simulated payment is confirmed, but the latest workspace data did not load. <button type="button" className="text-button" onClick={async () => { try { await refreshWorkspace(); setWorkspaceRefreshError(false); notify("Workspace refreshed"); } catch { notify("Workspace is still unavailable. The confirmed payment was not repeated."); } }}>Retry refresh</button></div>}
    {confirmation && <div className="confirmation-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) resolveConfirmation(false); }}><section className="confirmation-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description" onKeyDown={(event) => { if (event.key === "Escape") resolveConfirmation(false); if (event.key === "Tab") { const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")); const first = buttons[0]; const last = buttons[buttons.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } } }}><span className="modal-icon"><ShieldCheck size={20} /></span><h2 id="confirm-title">{confirmation.title}</h2><p id="confirm-description">{confirmation.message}</p><div className="confirmation-actions"><button type="button" className="button button-secondary" onClick={() => resolveConfirmation(false)}>Cancel</button><button type="button" className="button button-primary" autoFocus onClick={() => resolveConfirmation(true)}>{confirmation.confirmLabel}</button></div></section></div>}
    {toast && <div className="toast-message" role="status"><Check size={16} />{toast}</div>}
  </div>;
}

function AccountRow({ account }: { account: DemoAccount }) {
  return <div className="account-row"><span className="account-monogram" style={{ color: account.accent, "--bank-accent": account.accent, background: account.bankId === "canara" ? account.accent : `${account.accent}12` } as React.CSSProperties}><BankLogo bankId={account.bankId} bankName={account.bankName} /></span><span className="account-bank"><strong>{account.bankName}</strong><small>{account.accountType} ···· {account.mask}</small></span><strong className="account-value">{formatINR(account.balancePaise)}</strong><MoreHorizontal size={18} className="row-more" /></div>;
}

function TransactionTable({ rows, accounts, onReceipt }: { rows: DemoTransaction[]; accounts: DemoAccount[]; onReceipt: (txn: DemoTransaction) => void }) {
  return <div className="table-wrap"><table className="txn-table"><thead><tr><th>Transaction</th><th>Category</th><th>Payment method</th><th>Date & time</th><th>Status</th><th className="amount-head">Amount</th><th /></tr></thead><tbody>{rows.map((txn) => <tr key={txn.id}><td><span className={`merchant-icon ${txn.amountPaise > 0 ? "merchant-income" : ""}`}>{txn.amountPaise > 0 ? <ArrowDownLeft size={17} /> : <IndianRupee size={16} />}</span><span className="merchant-copy"><strong>{txn.merchant}</strong><small>•••• {accounts.find((account) => account.id === txn.accountId)?.mask ?? "••••"}</small></span></td><td><span className="category-chip">{txn.category}</span></td><td>{txn.mode}</td><td>{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(txn.createdAt))}</td><td><span className={`txn-status status-${txn.status.toLowerCase()}`}><i />{txn.status}</span></td><td className={`txn-amount ${txn.amountPaise > 0 ? "positive" : ""}`}>{txn.amountPaise > 0 ? "+" : "−"}{formatINR(Math.abs(txn.amountPaise))}</td><td><button type="button" className="icon-button txn-more" aria-label={`View ${txn.merchant} receipt`} onClick={() => onReceipt(txn)}><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div>;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><div><Search size={18} /></div><strong>{title}</strong><span>{detail}</span></div>;
}

type CalculatorSettings = { kind: string; amount: string; rate: string; years: string; principal: string; emiRate: string; emiMonths: string };

function CalculatorPanel({ calculator, setCalculator }: { calculator: CalculatorSettings; setCalculator: React.Dispatch<React.SetStateAction<CalculatorSettings>> }) {
  const monthly = Number(calculator.amount) || 0;
  const rate = Number(calculator.rate) || 0;
  const years = Number(calculator.years) || 0;
  const sipValue = calculateSIP(monthly, rate, years);
  const fdValue = calculateFD(monthly, rate, years);
  const rdValue = calculateRD(monthly, rate, years);
  const loan = Number(calculator.principal) || 0;
  const monthlyRate = (Number(calculator.emiRate) || 0) / 1200;
  const emiMonths = Number(calculator.emiMonths) || 1;
  const emi = monthlyRate ? loan * monthlyRate * Math.pow(1 + monthlyRate, emiMonths) / (Math.pow(1 + monthlyRate, emiMonths) - 1) : loan / emiMonths;
  const result = calculator.kind === "SIP" ? { label: "Estimated value", amount: sipValue * 100 } : calculator.kind === "FD" ? { label: "Estimated maturity", amount: fdValue * 100 } : calculator.kind === "RD" ? { label: "Estimated maturity", amount: rdValue * 100 } : { label: "Monthly EMI", amount: emi * 100 };
  return <section className="calculators-layout"><div className="panel calculator-panel"><div className="panel-head"><div><h2>Plan with a little more clarity</h2><p>Illustrative calculators for everyday decisions.</p></div><LayoutGrid size={19} className="muted-icon" /></div><div className="calculator-tabs">{["SIP", "FD", "RD", "EMI"].map((kind) => <button type="button" className={calculator.kind === kind ? "selected" : ""} key={kind} onClick={() => setCalculator({ ...calculator, kind })}>{kind} calculator</button>)}</div>{calculator.kind === "EMI" ? <div className="calculator-fields"><label className="field-label">Loan amount (₹)<input type="number" min="1" value={calculator.principal} onChange={(e) => setCalculator({ ...calculator, principal: e.target.value })} /></label><label className="field-label">Annual interest rate (%)<input type="number" min="0" max="100" step="0.1" value={calculator.emiRate} onChange={(e) => setCalculator({ ...calculator, emiRate: e.target.value })} /></label><label className="field-label">Tenure (months)<input type="number" min="1" max="600" value={calculator.emiMonths} onChange={(e) => setCalculator({ ...calculator, emiMonths: e.target.value })} /></label></div> : <div className="calculator-fields"><label className="field-label">{calculator.kind === "SIP" || calculator.kind === "RD" ? "Monthly contribution (₹)" : "Lump sum deposit (₹)"}<input type="number" min="1" value={calculator.amount} onChange={(e) => setCalculator({ ...calculator, amount: e.target.value })} /></label><label className="field-label">Annual interest / return (%)<input type="number" min="0" max="100" step="0.1" value={calculator.rate} onChange={(e) => setCalculator({ ...calculator, rate: e.target.value })} /></label><label className="field-label">Investment period (years)<input type="number" min="1" max="60" value={calculator.years} onChange={(e) => setCalculator({ ...calculator, years: e.target.value })} /></label></div>}<div className="calculator-result"><div><span>{result.label}</span><strong>{formatINR(Math.round(result.amount))}</strong><small>Estimate only. Returns are not guaranteed and actual values will vary.</small></div><div className="result-chart"><TrendingUp size={30} /></div></div><div className="calculator-note"><CircleHelp size={15} /> SIP and deposit estimates use standard compounding assumptions. Consult a qualified adviser for personal guidance.</div></div><div className="panel calculator-info"><div className="info-art"><span>₹</span><div /></div><h3>Small steps add up.</h3><p>Explore how contribution, time and assumptions affect an illustrative outcome.</p><div className="info-points"><span><Check size={15} /> Edit assumptions anytime</span><span><Check size={15} /> No investment account connected</span><span><Check size={15} /> Estimates are not a promise</span></div></div></section>;
}
