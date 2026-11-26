export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <main className="auth-layout"><div className="auth-content">{children}</div><aside className="auth-visual"><div className="auth-visual-orb">₹</div><p>One clear view<br />of your money.</p><span>Bankify India · Demo finance dashboard</span></aside></main>;
}
