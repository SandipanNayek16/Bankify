"use client";

import { useState, type FormEvent } from "react";
import { Plus, Target } from "lucide-react";
import { formatINR, type DemoState } from "@/lib/demo-bank";

type Goal = DemoState["savingsGoals"][number];
type GoalInput = { id?: string; name: string; targetPaise: number; targetDate?: string };

function parseAmount(value: string) {
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [rupees, fraction = ""] = value.trim().split(".");
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) && paise > 0 && paise <= 10_000_000_000 ? paise : null;
}

export default function SavingsGoalManager({ goals, onContribute, onSave, onDelete, confirmDelete }: {
  goals: Goal[];
  onContribute: (goalId: string, amountPaise: number) => Promise<void>;
  onSave: (goal: GoalInput) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
  confirmDelete: (goalName: string) => Promise<boolean>;
}) {
  const [creating, setCreating] = useState(false);
  return <div className="goal-manager-list">
    {goals.length > 0 && <button className="button button-secondary goal-create" type="button" onClick={() => setCreating((value) => !value)}><Plus size={15} />{creating ? "Cancel new goal" : "Create a savings goal"}</button>}
    {creating && <section className="panel goals-panel" aria-label="Create new savings goal"><h2>Create a savings goal</h2><GoalEditor onSave={async (input) => { await onSave(input); setCreating(false); }} onCancel={() => setCreating(false)} /></section>}
    {goals.map((goal) => <GoalCard key={goal.id} goal={goal} onContribute={onContribute} onSave={onSave} onDelete={onDelete} confirmDelete={confirmDelete} />)}
    {goals.length === 0 && <section className="panel goals-panel"><h2>Create your first savings goal</h2><p className="goal-note">Set a personal target and track simulated contributions.</p><GoalEditor onSave={onSave} /></section>}
  </div>;
}

function GoalEditor({ goal, onSave, onCancel }: { goal?: Goal; onSave: (input: GoalInput) => Promise<void>; onCancel?: () => void }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? String(goal.targetPaise / 100) : "");
  const [date, setDate] = useState(goal?.targetDate ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetPaise = parseAmount(target);
    if (name.trim().length < 2 || name.trim().length > 60 || targetPaise === null) {
      setError("Enter a goal name and a target between ₹0.01 and ₹10 crore.");
      return;
    }
    if (goal && targetPaise < goal.savedPaise) {
      setError("The target cannot be below the amount already saved.");
      return;
    }
    setBusy(true);
    setError("");
    try { await onSave({ ...(goal ? { id: goal.id } : {}), name: name.trim(), targetPaise, ...(date ? { targetDate: date } : {}) }); onCancel?.(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The goal could not be saved."); }
    finally { setBusy(false); }
  }
  return <form className="goal-editor" onSubmit={submit}>
    <label className="field-label">Goal name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="e.g. Emergency fund" required /></label>
    <label className="field-label">Target amount (₹)<input type="number" min="0.01" max="100000000" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} required /></label>
    <label className="field-label">Target date <span className="optional">Optional</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="goal-editor-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving…" : goal ? "Save changes" : "Create goal"}</button>{onCancel && <button className="button button-secondary" type="button" onClick={onCancel}>Cancel</button>}</div>
  </form>;
}

function GoalCard({ goal, onContribute, onSave, onDelete, confirmDelete }: {
  goal: Goal;
  onContribute: (goalId: string, amountPaise: number) => Promise<void>;
  onSave: (input: GoalInput) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
  confirmDelete: (goalName: string) => Promise<boolean>;
}) {
  const progress = Math.min(100, Math.round(goal.savedPaise / goal.targetPaise * 100));
  const [amount, setAmount] = useState("5000");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function contribute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountPaise = parseAmount(amount);
    if (amountPaise === null || amountPaise > goal.targetPaise - goal.savedPaise) { setError("Enter a valid amount no greater than the remaining goal amount."); return; }
    setBusy(true); setError("");
    try { await onContribute(goal.id, amountPaise); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Contribution failed."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (goal.savedPaise > 0) { setError("This goal has savings. Move them out before deleting the goal."); return; }
    if (!await confirmDelete(goal.name)) return;
    setBusy(true); setError("");
    try { await onDelete(goal.id); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The goal could not be deleted."); }
    finally { setBusy(false); }
  }
  return <section className="panel goals-panel" aria-label={`${goal.name} savings goal`}>
    <div className="panel-head"><div><h2>Savings goal</h2><p>Track progress from your simulated balances.</p></div><Target size={19} className="muted-icon" /></div>
    <div className="goal-orb" style={{ background: `conic-gradient(#54af8c 0% ${progress}%, var(--surface-soft) ${progress}% 100%)` }}><div><span>{goal.name}</span><strong>{formatINR(goal.savedPaise)}</strong><small>of {formatINR(goal.targetPaise)}</small></div></div>
    <div className="goal-progress"><i style={{ width: `${progress}%` }} /></div>
    <div className="goal-meta"><span>{progress}% saved</span><span>{formatINR(Math.max(0, goal.targetPaise - goal.savedPaise))} to go</span></div>
    {goal.targetDate && <p className="goal-target-date">Target date: {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(`${goal.targetDate}T00:00:00+05:30`))}</p>}
    <form className="goal-contribution-form" onSubmit={contribute}><label className="field-label">Contribution amount (₹)<input type="number" min="0.01" max="100000000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={progress >= 100 || busy} /></label><button className="button button-secondary goal-add" type="submit" disabled={progress >= 100 || busy}>{busy ? "Processing…" : "Add to goal"}</button></form>
    {error && <p className="form-error" role="alert">{error}</p>}
    <details className="goal-settings" open={editing} onToggle={(event) => setEditing(event.currentTarget.open)}><summary>Edit or remove goal</summary><GoalEditor goal={goal} onSave={onSave} onCancel={() => setEditing(false)} />{goal.savedPaise === 0 && <button className="button button-danger goal-delete" type="button" onClick={() => void remove()} disabled={busy}>Delete goal</button>}</details>
    <p className="goal-note">Simulated only. Contributions move from a linked account into this goal tracker.</p>
  </section>;
}
