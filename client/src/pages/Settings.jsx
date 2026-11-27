import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon";
import { ConfirmDialog, ErrorBox, Modal, NoteBox, Spinner, initials, toast } from "../components/ui";
import {
  changePassword,
  createUser,
  deleteUser,
  getDealerProfile,
  getServerHealth,
  listUsers,
  resetUserPassword,
  saveDealerProfile,
  updateUser,
} from "../lib/api";
import { ROLE_LABELS } from "../lib/constants";
import { date, dateTime } from "../lib/format";
import { useAuthStore } from "../store/authStore";

/* ---------- My account --------------------------------------------------- */

function Account() {
  const user = useAuthStore((s) => s.user);
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.next.length < 8) return setError("New password must be at least 8 characters");
    if (form.next !== form.confirm) return setError("The two new passwords don't match");
    setSaving(true);
    try {
      await changePassword(form.current, form.next);
      setForm({ current: "", next: "", confirm: "" });
      toast.success("Password changed");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack">
      <section className="panel">
        <div className="panel-body row">
          <div className="avatar" style={{ width: 46, height: 46, background: "var(--ink)", fontSize: 16 }}>{initials(user?.name)}</div>
          <div>
            <div className="cell-title" style={{ fontSize: 16 }}>{user?.name}</div>
            <div className="muted">{user?.email}, {ROLE_LABELS[user?.role]}</div>
          </div>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head"><h2>Change password</h2></div>
        <form className="panel-body stack" onSubmit={submit} style={{ maxWidth: 420 }}>
          <label className="field">
            <span>Current password</span>
            <input className="input" type="password" autoComplete="current-password" value={form.current} onChange={set("current")} required />
          </label>
          <label className="field">
            <span>New password</span>
            <input className="input" type="password" autoComplete="new-password" value={form.next} onChange={set("next")} required />
            <small>At least 8 characters</small>
          </label>
          <label className="field">
            <span>Repeat new password</span>
            <input className="input" type="password" autoComplete="new-password" value={form.confirm} onChange={set("confirm")} required />
          </label>
          {error ? <ErrorBox>{error}</ErrorBox> : null}
          <div>
            <button className="btn btn-dark" type="submit" disabled={saving}>{saving ? "Saving…" : "Change password"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

/* ---------- Dealership profile ------------------------------------------ */

const PROFILE_FIELDS = [
  ["dealerName", "Dealership name *", "span-2"],
  ["address", "Address", "span-2"],
  ["phone", "Phone", ""],
  ["email", "Email", ""],
  ["businessRegNo", "Business registration no.", ""],
  ["invoiceFooter", "Message at the bottom of invoices", "span-2"],
];

function Dealership() {
  const isAdmin = useAuthStore((s) => s.hasRole("ADMIN"));
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDealerProfile().then(setForm).catch((e) => setError(e.message));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      setForm(await saveDealerProfile(form));
      toast.success("Dealership details saved");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!form) return error ? <ErrorBox>{error}</ErrorBox> : <Spinner />;

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Dealership details</h2>
        <span className="small muted">Printed at the top of every invoice</span>
      </div>
      <form className="panel-body stack" onSubmit={submit}>
        {!isAdmin ? <NoteBox>Only an administrator can change these details.</NoteBox> : null}
        <div className="form-grid">
          {PROFILE_FIELDS.map(([key, label, cls]) => (
            <label className={`field ${cls}`} key={key}>
              <span>{label}</span>
              <input
                className="input"
                value={form[key] || ""}
                disabled={!isAdmin}
                required={key === "dealerName"}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        {error ? <ErrorBox>{error}</ErrorBox> : null}
        {isAdmin ? (
          <div>
            <button className="btn btn-dark" type="submit" disabled={saving}>{saving ? "Saving…" : "Save details"}</button>
          </div>
        ) : null}
      </form>
    </section>
  );
}

/* ---------- Users -------------------------------------------------------- */

function UserForm({ user, onClose, onSaved }) {
  const [form, setForm] = useState({ name: user?.name || "", email: user?.email || "", role: user?.role || "SALES", password: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (user) await updateUser(user.id, { name: form.name, email: form.email, role: form.role });
      else await createUser(form);
      toast.success(user ? "User updated" : "User added");
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={user ? `Edit ${user.name}` : "Add user"} onClose={onClose} busy={saving} size="sm">
      <form onSubmit={submit}>
        <div className="modal-body stack">
          <label className="field">
            <span>Name</span>
            <input className="input" value={form.name} onChange={set("name")} required autoFocus />
          </label>
          <label className="field">
            <span>Email (used to sign in)</span>
            <input className="input" type="email" value={form.email} onChange={set("email")} required />
          </label>
          <label className="field">
            <span>Role</span>
            <select className="select" value={form.role} onChange={set("role")}>
              {Object.entries(ROLE_LABELS).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
            <small>
              {form.role === "SALES"
                ? "Sells vehicles, manages customers, reserves stock."
                : form.role === "MANAGER"
                  ? "Everything a sales executive can do, plus stock, prices, dashboard, payments and cancellations."
                  : "Everything, plus users and dealership details."}
            </small>
          </label>
          {!user ? (
            <label className="field">
              <span>Starting password</span>
              <input className="input" type="text" value={form.password} onChange={set("password")} minLength={8} required />
              <small>At least 8 characters. They can change it in Settings.</small>
            </label>
          ) : null}
          {error ? <ErrorBox>{error}</ErrorBox> : null}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : user ? "Save changes" : "Add user"}</button>
        </div>
      </form>
    </Modal>
  );
}

function Users() {
  const me = useAuthStore((s) => s.user);
  const [users, setUsers] = useState(null);
  const [error, setError] = useState("");
  const [formFor, setFormFor] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [deleteFor, setDeleteFor] = useState(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  const load = useCallback(() => {
    listUsers().then(setUsers).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const run = async (fn, done) => {
    setBusy(true);
    setDialogError("");
    try {
      await fn();
      toast.success(done);
      setResetFor(null);
      setDeleteFor(null);
      load();
    } catch (e) {
      setDialogError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Users</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setFormFor("new")}>
          <Icon name="plus" size={14} /> Add user
        </button>
      </div>
      {error ? <div className="panel-body"><ErrorBox>{error}</ErrorBox></div> : null}
      {!users && !error ? <Spinner /> : null}
      {users ? (
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Added</th>
              <th className="right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="cell-title">{u.name}{u.id === me?.id ? <span className="muted small"> (you)</span> : null}</div>
                  <div className="cell-sub">{u.email}</div>
                </td>
                <td>{ROLE_LABELS[u.role] || u.role}</td>
                <td>{date(u.createdAt)}</td>
                <td className="right">
                  <span className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
                    <button className="btn btn-sm btn-ghost" onClick={() => setFormFor(u)}>Edit</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => { setInput(""); setDialogError(""); setResetFor(u); }}>Reset password</button>
                    {u.id !== me?.id ? (
                      <button className="btn btn-sm btn-ghost" style={{ color: "var(--stop)" }} onClick={() => { setDialogError(""); setDeleteFor(u); }}>Delete</button>
                    ) : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {formFor ? <UserForm user={formFor === "new" ? null : formFor} onClose={() => setFormFor(null)} onSaved={() => { setFormFor(null); load(); }} /> : null}
      {resetFor ? (
        <ConfirmDialog
          title={`New password for ${resetFor.name}`}
          confirmLabel="Set password"
          tone="dark"
          busy={busy}
          error={dialogError}
          onClose={() => setResetFor(null)}
          onConfirm={() => run(() => resetUserPassword(resetFor.id, input), "Password reset")}
        >
          <label className="field">
            <span>New password (at least 8 characters)</span>
            <input className="input" type="text" value={input} onChange={(e) => setInput(e.target.value)} autoFocus />
          </label>
        </ConfirmDialog>
      ) : null}
      {deleteFor ? (
        <ConfirmDialog
          title={`Delete ${deleteFor.name}?`}
          message="They won't be able to sign in. Users who have made sales can't be deleted — change their role instead."
          confirmLabel="Delete user"
          busy={busy}
          error={dialogError}
          onClose={() => setDeleteFor(null)}
          onConfirm={() => run(() => deleteUser(deleteFor.id), "User deleted")}
        />
      ) : null}
    </section>
  );
}

/* ---------- System status ------------------------------------------------ */

function System() {
  const [health, setHealth] = useState(null);
  const load = useCallback(async () => {
    setHealth(null);
    setHealth(await getServerHealth());
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!health) return <Spinner />;
  const ok = health.status === "ok";
  const rows = [
    ["Server", ok ? "Running" : "Not reachable"],
    ["Mode", health.environment || "—"],
    ["Database", health.database?.location || health.database?.host || "—"],
    ["Cloud backup (Supabase)", health.syncStatus?.supabaseConnected ? (health.syncStatus.online ? "Connected" : "Configured, offline") : "Not set up"],
    ["Receipt printer", health.printerStatus?.loaded ? `${health.printerStatus.type}${health.printerStatus.type === "noop" ? " (prints to server console)" : ""}` : "Not loaded"],
    ["AI suggestions", health.aiInsightsEnabled ? "On" : "Off — add ANTHROPIC_API_KEY to .env"],
    ["Checked", dateTime(health.timestamp)],
  ];
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>System status</h2>
        <button className="btn btn-sm" onClick={load}><Icon name="refresh" size={14} /> Check again</button>
      </div>
      <div className="panel-body list-rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <span className="muted">{k}</span>
            <strong style={{ textAlign: "right", wordBreak: "break-all" }}>{v}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Page --------------------------------------------------------- */

export default function Settings() {
  const hasRole = useAuthStore((s) => s.hasRole);
  const tabs = [
    { key: "account", label: "My account", icon: "user", el: <Account />, role: "SALES" },
    { key: "dealer", label: "Dealership", icon: "bank", el: <Dealership />, role: "SALES" },
    { key: "users", label: "Users", icon: "users", el: <Users />, role: "ADMIN" },
    { key: "system", label: "System status", icon: "info", el: <System />, role: "MANAGER" },
  ].filter((t) => hasRole(t.role));
  const [active, setActive] = useState("account");
  const current = tabs.find((t) => t.key === active) || tabs[0];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Your account and how the dealership appears on invoices.</p>
        </div>
      </div>
      <div className="settings">
        <nav className="settings-nav" aria-label="Settings sections">
          {tabs.map((t) => (
            <button key={t.key} className={current.key === t.key ? "on" : ""} onClick={() => setActive(t.key)}>
              <Icon name={t.icon} size={17} />
              {t.label}
            </button>
          ))}
        </nav>
        <div>{current.el}</div>
      </div>
    </div>
  );
}
