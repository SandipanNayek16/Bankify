import Link from "next/link";
import { resendVerificationAction, logoutAction } from "../actions";
import { requireUser } from "@/lib/auth";

export default async function VerifyEmail({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const [params, user] = await Promise.all([searchParams, requireUser()]);
  return <section className="auth-form-wrap">
    <div className="auth-brand"><span className="auth-brand-mark">₹</span><span>bankify<span>.in</span></span></div>
    <p className="auth-eyebrow">EMAIL VERIFICATION</p><h1>Check your inbox</h1>
    <p className="auth-description">{user ? `We sent a verification link to ${user.email}.` : "A verification link was sent to the email used during registration."}</p>
    {params.sent && <p className="auth-message auth-success" role="status">A new verification email has been sent.</p>}
    {params.error && <p className="auth-message" role="alert">We could not send the email. Check your Appwrite email configuration.</p>}
    <form action={resendVerificationAction} className="auth-form"><button type="submit">Resend verification email</button></form>
    <form action={logoutAction} className="auth-form auth-secondary"><button type="submit">Sign out</button></form>
    <p className="auth-switch"><Link href="/sign-in">Return to sign in</Link></p>
  </section>;
}
