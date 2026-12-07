import Link from "next/link";
import { ArrowRight, Check, CircleHelp, Database, LockKeyhole, ShieldCheck, WalletCards } from "lucide-react";

export default function TrustCenter({ authenticated, email, accounts, transactions, beneficiaries }: {
  authenticated: boolean;
  email?: string;
  accounts: number;
  transactions: number;
  beneficiaries: number;
}) {
  return <section className="trust-center-stack" aria-labelledby="trust-center-title">
    <div className="trust-hero panel">
      <span className="trust-hero-icon"><ShieldCheck size={24} /></span>
      <div><span className="eyebrow">BANKIFY INDIA · TRUST CENTER</span><h2 id="trust-center-title">Know what this workspace does</h2><p>Bankify is a personal finance portfolio demo. Every account, balance, QR and payment shown here is simulated.</p></div>
      <span className="trust-demo-badge"><span /> Demo mode active</span>
    </div>
    <div className="trust-status-grid">
      <article className="panel trust-status-card"><span className="trust-status-icon"><Database size={19} /></span><div><small>Workspace storage</small><strong>{authenticated ? "PostgreSQL workspace" : "This browser only"}</strong><p>{authenticated ? "Your demo records are scoped to your signed-in account." : "Demo records use isolated browser storage for this session."}</p></div></article>
      <article className="panel trust-status-card"><span className="trust-status-icon"><LockKeyhole size={19} /></span><div><small>Sign-in status</small><strong>{authenticated ? "Verified workspace" : "Guest demo"}</strong><p>{authenticated ? email || "Verified account" : "No account session is connected."}</p></div></article>
      <article className="panel trust-status-card"><span className="trust-status-icon"><WalletCards size={19} /></span><div><small>Bank connections</small><strong>{accounts} simulated account{accounts === 1 ? "" : "s"}</strong><p>No bank login or account credentials are collected.</p></div></article>
    </div>
    <div className="panel trust-details-panel"><div className="panel-head"><div><h2>Data and payment boundaries</h2><p>What is stored and what stays switched off.</p></div><CircleHelp size={20} className="muted-icon" /></div>
      <div className="privacy-list">
        <p><Check size={16} /> Payments, QR scans, transfers and bill payments only update the demo ledger. Nothing is sent to UPI, IMPS, NEFT or RTGS networks.</p>
        <p><Check size={16} /> Bank selection creates a synthetic account. It does not connect to a bank or access real balances.</p>
        <p><Check size={16} /> The app never asks for banking passwords, OTPs, UPI PINs, Aadhaar or PAN.</p>
        <p><Check size={16} /> Payment amounts are validated on the server for signed-in workspaces and stored in integer paise.</p>
      </div>
      <div className="trust-data-summary"><span><strong>{transactions}</strong> simulated transaction records</span><span><strong>{beneficiaries}</strong> saved demo beneficiaries</span></div>
      <div className="trust-links"><Link href="/settings" className="button button-secondary">Workspace settings <ArrowRight size={15} /></Link><a href="https://github.com/SandipanNayek16/Bankify/blob/main/SECURITY.md" target="_blank" rel="noreferrer" className="text-button">Read security notes</a></div>
    </div>
  </section>;
}
