import Link from "next/link";
import { resetPasswordAction } from "../actions";

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ userId?: string; secret?: string; error?: string }> }) {
  const params = await searchParams;
  const validLink = Boolean(params.userId && params.secret);
  return <section className="auth-form-wrap">
    <div className="auth-brand"><span className="auth-brand-mark">₹</span><span>bankify<span>.in</span></span></div>
    <p className="auth-eyebrow">ACCOUNT RECOVERY</p><h1>Choose a new password</h1>
    <p className="auth-description">Use at least 8 characters. Recovery links expire.</p>
    {params.error && <p className="auth-message" role="alert">This recovery link is invalid or expired. Request a new one.</p>}
    {validLink ? <form action={resetPasswordAction} className="auth-form"><input type="hidden" name="userId" value={params.userId} /><input type="hidden" name="secret" value={params.secret} /><label>New password<input type="password" name="password" autoComplete="new-password" required minLength={8} maxLength={256} /></label><button type="submit">Update password</button></form> : <p className="auth-switch"><Link href="/forgot-password">Request a new recovery link</Link></p>}
  </section>;
}
