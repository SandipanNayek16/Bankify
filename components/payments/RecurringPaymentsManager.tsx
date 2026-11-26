"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BellRing, CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { formatINR, type DemoRecurringPayment } from "@/lib/demo-bank";

type RecurringInput = Omit<DemoRecurringPayment, "id" | "active"> & { id?: string; active?: boolean };

function parseAmount(value: string) {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [rupees, fraction = ""] = value.trim().split(".");
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 && paise <= 10_000_000_000 ? paise : null;
}

function dateOnly(value: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export default function RecurringPaymentsManager({ items, onSave, onDelete, confirmDelete }: {
  items: DemoRecurringPayment[];
  onSave: (item: RecurringInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  confirmDelete: (name: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<DemoRecurringPayment | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [today, setToday] = useState("");
  useEffect(() => { const timer = window.setTimeout(() => setToday(dateOnly(new Date().toISOString())), 0); return () => window.clearTimeout(timer); }, []);
  const nextWeek = today ? dateOnly(new Date(new Date(`${today}T12:00:00Z`).getTime() + 7 * 86_400_000).toISOString()) : "";
  const dueSoon = items.filter((item) => today && item.active && dateOnly(item.nextDueAt) <= nextWeek).sort((a, b) => a.nextDueAt.localeCompare(b.nextDueAt));
  const overdueCount = dueSoon.filter((item) => dateOnly(item.nextDueAt) < today).length;
  const upcomingCount = dueSoon.length - overdueCount;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const amountPaise = parseAmount(String(form.get("amount") ?? ""));
    const frequency = String(form.get("frequency") ?? "");
    const nextDueDate = String(form.get("nextDueDate") ?? "");
    if (name.length < 2 || name.length > 80 || amountPaise === null || !["Weekly", "Monthly", "Quarterly", "Yearly"].includes(frequency) || !/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate)) {
      setError("Enter a bill name, valid amount, frequency, and due date.");
      return;
    }
    setBusy(true); setError("");
    try {
      await onSave({ ...(editing ? { id: editing.id, active: editing.active } : {}), name, amountPaise, frequency: frequency as DemoRecurringPayment["frequency"], nextDueAt: new Date(`${nextDueDate}T00:00:00+05:30`).toISOString() });
      setEditing(null); setCreating(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The recurring payment could not be saved."); }
    finally { setBusy(false); }
  }

  async function toggle(item: DemoRecurringPayment) {
    setBusy(true); setError("");
    try { await onSave({ id: item.id, name: item.name, amountPaise: item.amountPaise, frequency: item.frequency, nextDueAt: item.nextDueAt, active: !item.active }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The reminder could not be updated."); }
    finally { setBusy(false); }
  }

  async function remove(item: DemoRecurringPayment) {
    if (!await confirmDelete(item.name)) return;
    setBusy(true); setError("");
    try { await onDelete(item.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The recurring payment could not be deleted."); }
    finally { setBusy(false); }
  }

  return <section className="panel recurring-panel" aria-labelledby="recurring-heading">
    <div className="panel-head"><div><h2 id="recurring-heading">Recurring payments</h2><p>Due dates are reminders only; no bill is paid automatically.</p></div><BellRing size={18} className="muted-icon" /></div>
    <div className="recurring-due" role="status"><CalendarClock size={16} /><span>{overdueCount ? `${overdueCount} overdue` : "No overdue payments"} · {upcomingCount ? `${upcomingCount} due in the next 7 days` : "none due in the next 7 days"}</span></div>
    {(creating || editing) && <form className="recurring-editor" onSubmit={save}>
      <label className="field-label">Bill or subscription<input name="name" maxLength={80} defaultValue={editing?.name ?? ""} placeholder="e.g. Home internet" required /></label>
      <div className="form-two"><label className="field-label">Amount (₹)<input name="amount" type="number" min="0.01" max="100000000" step="0.01" defaultValue={editing ? String(editing.amountPaise / 100) : ""} required /></label><label className="field-label">Frequency<select name="frequency" defaultValue={editing?.frequency ?? "Monthly"}><option>Weekly</option><option>Monthly</option><option>Quarterly</option><option>Yearly</option></select></label></div>
      <label className="field-label">Next due date<input name="nextDueDate" type="date" defaultValue={editing ? dateOnly(editing.nextDueAt) : today} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="goal-editor-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add reminder"}</button><button className="button button-secondary" type="button" onClick={() => { setEditing(null); setCreating(false); setError(""); }}>Cancel</button></div>
    </form>}
    {!creating && !editing && <button type="button" className="button button-secondary recurring-add" onClick={() => setCreating(true)}><Plus size={15} /> Add recurring bill</button>}
    {error && !creating && !editing && <p className="form-error" role="alert">{error}</p>}
    <div className="recurring-list">{items.length === 0 && !creating ? <p className="recurring-empty">Add subscriptions or regular bills to keep their due dates in view.</p> : items.map((item) => <article className={`recurring-row ${item.active ? "" : "is-inactive"}`} key={item.id}><div className="recurring-copy"><strong>{item.name}</strong><small>{item.frequency} · Due {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(item.nextDueAt))}</small></div><strong className="recurring-amount">{formatINR(item.amountPaise)}</strong><button className="text-button recurring-toggle" type="button" onClick={() => void toggle(item)} disabled={busy}>{item.active ? "Pause" : "Resume"}</button><button className="icon-button" type="button" aria-label={`Edit ${item.name}`} onClick={() => { setCreating(false); setEditing(item); setError(""); }} disabled={busy}><Pencil size={14} /></button><button className="icon-button" type="button" aria-label={`Delete ${item.name}`} onClick={() => void remove(item)} disabled={busy}><Trash2 size={14} /></button></article>)}</div>
  </section>;
}
