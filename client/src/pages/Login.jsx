import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { ErrorBox } from "../components/ui";
import { useAuthStore } from "../store/authStore";

const DEMO = [
  { label: "Administrator", email: "admin@dealer.lk", password: "admin123" },
  { label: "Manager", email: "manager@dealer.lk", password: "manager123" },
  { label: "Sales executive", email: "sales@dealer.lk", password: "sales123" },
];

export default function Login() {
  const user = useAuthStore((s) => s.user);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const login = useAuthStore((s) => s.login);
  const isLoggingIn = useAuthStore((s) => s.isLoggingIn);
  const loginError = useAuthStore((s) => s.loginError);
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (!isInitializing && user) return <Navigate to="/sale" replace />;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await login(email.trim(), password);
      const from = location.state?.from;
      navigate(from && from !== "/login" ? from : "/sale", { replace: true });
    } catch {
      // message shown from store
    }
  };

  return (
    <div className="login">
      <section className="login-art">
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark">
            <Icon name="car" size={20} strokeWidth={2} />
          </div>
          <div>
            <div className="brand-name">DriveLine</div>
            <div className="brand-sub">Dealer POS</div>
          </div>
        </div>
        <div>
          <h1>Every vehicle, every deal, one desk.</h1>
          <p>
            Keep your showroom stock, customers, trade-ins, leasing and invoices in one place. Works offline —
            sales are saved on this computer and backed up when you're online.
          </p>
        </div>
        <div className="row" style={{ gap: 8, position: "relative", zIndex: 1 }}>
          <span className="plate">WP CAB-2026</span>
          <span className="small" style={{ color: "#8f9bb3" }}>
            Built for Sri Lankan vehicle dealers
          </span>
        </div>
      </section>

      <section className="login-form-wrap">
        <form className="login-form stack" onSubmit={submit}>
          <div>
            <h2>Sign in</h2>
            <p className="muted">Use the email and password your administrator gave you.</p>
          </div>
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </label>
          <label className="field">
            <span>Password</span>
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {loginError ? <ErrorBox>{loginError}</ErrorBox> : null}
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={isLoggingIn}>
            {isLoggingIn ? "Signing in…" : "Sign in"}
          </button>

          <div className="demo-accounts">
            <div className="muted" style={{ marginBottom: 4 }}>
              Demo accounts (from the sample data) — click to fill in:
            </div>
            {DEMO.map((d) => (
              <button
                type="button"
                key={d.email}
                onClick={() => {
                  setEmail(d.email);
                  setPassword(d.password);
                }}
              >
                <strong>{d.label}</strong>
                <span className="muted">{d.email}</span>
              </button>
            ))}
          </div>
        </form>
      </section>
    </div>
  );
}
