import Link from "next/link";
import { signUpAction } from "../actions";

export default async function SignUp({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const message = params.error === "setup" ? "Authentication is not configured. Add Appwrite endpoint and project ID." : params.error === "invalid" ? "Check your name, email and password. Passwords must be at least 8 characters." : params.error ? "We could not create this account. Check the details or try signing in." : "";
  return <section className="auth-form-wrap">
    <div className="auth-brand"><span className="auth-brand-mark">₹</span><span>bankify<span>.in</span></span></div>
    <p className="auth-eyebrow">PERSONAL FINANCE, INDIA</p>
    <h1>Create your account</h1><p className="auth-description">Your account is secured by Appwrite Authentication.</p>
    {message && <p className="auth-message" role="alert">{message}</p>}
    <form action={signUpAction} className="auth-form">
      <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={128} /></label>
      <label>Email address<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      <label>Password<input type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={256} /></label>
      <button type="submit">Create account</button>
    </form>
    <p className="auth-switch">Already registered? <Link href="/sign-in">Sign in</Link></p>
    <p className="auth-footnote">Email verification is required. Bankify never asks for bank passwords, OTPs or UPI PINs.</p>
  </section>;
}
