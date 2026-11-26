import Link from "next/link";
import { recoveryAction } from "../actions";

export default async function ForgotPassword({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const params = await searchParams;
  return <section className="auth-form-wrap">
    <div className="auth-brand"><span className="auth-brand-mark">₹</span><span>bankify<span>.in</span></span></div>
    <p className="auth-eyebrow">ACCOUNT RECOVERY</p><h1>Reset your password</h1>
    <p className="auth-description">We’ll send a secure recovery link if the email belongs to an account.</p>
    {params.sent && <p className="auth-message auth-success" role="status">If the account exists, a password recovery link is on its way.</p>}
    {params.error && <p className="auth-message" role="alert">Enter a valid email address or configure Appwrite first.</p>}
    <form action={recoveryAction} className="auth-form"><label>Email address<input type="email" name="email" autoComplete="email" required /></label><button type="submit">Send recovery link</button></form>
    <p className="auth-switch"><Link href="/sign-in">Back to sign in</Link></p>
  </section>;
}
