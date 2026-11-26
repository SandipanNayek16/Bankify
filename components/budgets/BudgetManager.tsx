"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2, Wallet } from "lucide-react";
import { formatINR } from "@/lib/demo-bank";

type Spending = { category: string; limitPaise: number; usedPaise: number };

function toPaise(value: string) {
  const trimmed = value.trim();
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [rupees, fraction = ""] = trimmed.split(".");
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

export default function BudgetManager({
  spending,
  onSave,
  onDelete,
  confirmDelete,
}: {
  spending: Spending[];
  onSave: (category: string, limitPaise: number) => Promise<void>;
  onDelete: (category: string) => Promise<void>;
  confirmDelete: (category: string) => Promise<boolean>;
}) {
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = category.trim();
    const limitPaise = toPaise(amount);
    if (name.length < 2 || name.length > 60 || limitPaise === null || limitPaise > 10_000_000_000) {
      setError("Enter a category and an amount greater than ₹0 (maximum ₹10 crore).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(name, limitPaise);
      setCategory("");
      setAmount("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The budget could not be saved.");
    } finally { setBusy(false); }
  }

  async function remove(name: string) {
    if (!await confirmDelete(name)) return;
    setBusy(true);
    setError("");
    try { await onDelete(name); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The budget could not be deleted."); }
    finally { setBusy(false); }
  }

  return <section className="panel budgets-panel" aria-labelledby="budgets-heading">
    <div className="panel-head"><div><h2 id="budgets-heading">Monthly budgets</h2><p>Actual spend comes from successful transactions this month.</p></div></div>
    <form className="budget-editor" onSubmit={save}>
      <label className="field-label">Category<input value={category} onChange={(event) => setCategory(event.target.value)} maxLength={60} placeholder="e.g. Health" required /></label>
      <label className="field-label">Monthly limit (₹)<input type="number" inputMode="decimal" min="0.01" max="100000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="10000" required /></label>
      <button className="button button-primary" type="submit" disabled={busy}><Plus size={15} />{busy ? "Saving…" : "Save budget"}</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="budget-list">{spending.map((item, index) => {
      const utilization = item.limitPaise > 0 ? Math.min(100, item.usedPaise / item.limitPaise * 100) : 0;
      return <div className="budget-item" key={item.category}>
        <div className="budget-title"><span className={`budget-icon budget-icon-${index}`}><Wallet size={17} /></span><div><strong>{item.category}</strong><small>{formatINR(item.usedPaise)} of {item.limitPaise > 0 ? formatINR(item.limitPaise) : "No limit set"}</small></div><b>{item.limitPaise > 0 ? `${Math.round(utilization)}%` : "—"}</b></div>
        <div className="budget-track"><i className={`bar-color-${index}`} style={{ width: `${utilization}%` }} /></div>
        <div className="budget-caption">{item.limitPaise > 0 ? `${formatINR(Math.max(0, item.limitPaise - item.usedPaise))} remaining` : "Add a limit to track this category."}{item.limitPaise > 0 && <button className="text-button budget-delete" type="button" onClick={() => void remove(item.category)} disabled={busy} aria-label={`Delete ${item.category} budget`}><Trash2 size={13} /> Delete</button>}</div>
      </div>;
    })}</div>
  </section>;
}
