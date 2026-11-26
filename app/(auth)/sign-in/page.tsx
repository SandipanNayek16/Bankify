import Link from "next/link";
import { signInAction } from "../actions";

const messages: Record<string, string> = {
  invalid: "Enter a valid email address and a password with at least 8 characters.",
  setup: "Authentication is not configured yet. Add the Appwrite endpoint and project ID.",
  credentials: "We could not sign you in. Check your details and email verification status.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ error?: string; reset?: string }> }) {
  const params = await searchParams;
  return <section className="auth-form-wrap">
    <div className="auth-brand"><span className="auth-brand-mark">₹</span><span>bankify<span>.in</span></span></div>
    <p className="auth-eyebrow">PERSONAL FINANCE, INDIA</p>
    <h1>Welcome back</h1><p className="auth-description">Sign in to your Bankify India account.</p>
    {params.error && <p className="auth-message" role="alert">{messages[params.error] ?? "Sign in could not be completed."}</p>}
    {params.reset && <p className="auth-message auth-success" role="status">Your password was updated. You can sign in now.</p>}
    <form action={signInAction} className="auth-form">
      <label>Email address<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required minLength={8} maxLength={256} /></label>
      <div className="auth-links"><Link href="/forgot-password">Forgot password?</Link></div>
      <button type="submit">Sign in</button>
    </form>
    <p className="auth-switch">New to Bankify? <Link href="/sign-up">Create an account</Link></p>
    <p className="auth-footnote">Authentication is optional. Explore demo mode without connecting a bank.</p>
  </section>;
}
