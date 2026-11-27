import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon";
import InvoiceModal from "../components/InvoiceModal";
import { ConfirmDialog, Empty, ErrorBox, Modal, SaleStatus, Spinner, toast } from "../components/ui";
import { createCustomer, deleteCustomer, getCustomer, listCustomers, updateCustomer } from "../lib/api";
import { date, lkr } from "../lib/format";
import { useAuthStore } from "../store/authStore";

function CustomerForm({ customer, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: customer?.name || "",
    phone: customer?.phone || "",
    nic: customer?.nic || "",
    email: customer?.email || "",
    address: customer?.address || "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const saved = customer ? await updateCustomer(customer.id, form) : await createCustomer(form);
      toast.success(customer ? "Customer updated" : "Customer added");
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={customer ? "Edit customer" : "Add customer"} onClose={onClose} busy={saving}>
      <form onSubmit={submit}>
        <div className="modal-body stack">
          <div className="form-grid">
            <label className="field span-2">
              <span>Full name *</span>
              <input className="input" value={form.name} onChange={set("name")} required autoFocus />
            </label>
            <label className="field">
              <span>Phone *</span>
              <input className="input" value={form.phone} onChange={set("phone")} required />
            </label>
            <label className="field">
              <span>NIC number</span>
              <input className="input" value={form.nic} onChange={set("nic")} placeholder="199012345678 or 901234567V" />
            </label>
            <label className="field span-2">
              <span>Email</span>
              <input className="input" type="email" value={form.email} onChange={set("email")} />
            </label>
            <label className="field span-2">
              <span>Address</span>
              <textarea className="textarea" rows={2} value={form.address} onChange={set("address")} />
            </label>
          </div>
          {error ? <ErrorBox>{error}</ErrorBox> : null}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : customer ? "Save changes" : "Add customer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CustomerDetail({ id, canDelete, onClose, onEdit, onChanged }) {
  const [c, setC] = useState(null);
  const [error, setError] = useState("");
  const [invoiceId, setInvoiceId] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    getCustomer(id).then(setC).catch((e) => setError(e.message));
  }, [id]);

  const doDelete = async () => {
    setBusy(true);
    setDeleteError("");
    try {
      await deleteCustomer(id);
      toast.success("Customer deleted");
      onChanged();
      onClose();
    } catch (e) {
      setDeleteError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={c?.name || "Customer"}
      subtitle={c ? [c.phone, c.nic && `NIC ${c.nic}`, c.email].filter(Boolean).join(", ") : ""}
      onClose={onClose}
      size="wide"
      footer={
        c ? (
          <>
            {canDelete && c.sales.length === 0 ? (
              <button className="btn btn-ghost" style={{ color: "var(--stop)" }} onClick={() => setConfirm(true)}>
                <Icon name="trash" size={16} /> Delete
              </button>
            ) : null}
            <div className="grow" />
            <button className="btn btn-dark" onClick={() => onEdit(c)}>
              <Icon name="edit" size={16} /> Edit
            </button>
          </>
        ) : null
      }
    >
      <div className="modal-body stack">
        {error ? <ErrorBox>{error}</ErrorBox> : null}
        {!c && !error ? <Spinner /> : null}
        {c ? (
          <>
            {c.address ? <p className="muted">{c.address}</p> : null}
            <div className="form-section">Purchases</div>
            {c.sales.length === 0 ? (
              <p className="muted">No purchases yet.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Vehicle</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {c.sales.map((s) => (
                    <tr key={s.id} className="clickable" onClick={() => setInvoiceId(s.id)}>
                      <td className="num">{s.invoiceNo}</td>
                      <td>{s.vehicle.year} {s.vehicle.make} {s.vehicle.model}</td>
                      <td>{date(s.createdAt)}</td>
                      <td><SaleStatus status={s.status} /></td>
                      <td className="right num">{lkr(s.totalLKR)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : null}
      </div>
      {invoiceId ? <InvoiceModal saleId={invoiceId} onClose={() => setInvoiceId(null)} /> : null}
      {confirm ? (
        <ConfirmDialog
          title="Delete this customer?"
          message="Their details will be removed. Customers with purchases can't be deleted."
          confirmLabel="Delete customer"
          busy={busy}
          error={deleteError}
          onConfirm={doDelete}
          onClose={() => setConfirm(false)}
        />
      ) : null}
    </Modal>
  );
}

export default function Customers() {
  const canDelete = useAuthStore((s) => s.hasRole("MANAGER"));
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [formFor, setFormFor] = useState(null);
  const [detailId, setDetailId] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setCustomers(await listCustomers(search.trim() || undefined));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Customers</h1>
          <p>Buyers and their purchase history. New customers are also added automatically from a sale.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setFormFor("new")}>
          <Icon name="plus" size={16} /> Add customer
        </button>
      </div>

      <div className="input-icon" style={{ marginBottom: 14, maxWidth: 420 }}>
        <Icon name="search" size={16} />
        <input className="input" placeholder="Search name, phone, NIC or email" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="panel">
        {loading ? (
          <Spinner />
        ) : error ? (
          <div className="panel-body"><ErrorBox>{error}</ErrorBox></div>
        ) : customers.length === 0 ? (
          <Empty icon="users" title={search ? "No customers match" : "No customers yet"}>
            {search ? "Check the spelling or search by phone number." : "Add a customer, or complete a sale and they're saved for you."}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>NIC</th>
                  <th className="right">Vehicles bought</th>
                  <th className="right">Total spent</th>
                  <th>Last purchase</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => setDetailId(c.id)}>
                    <td>
                      <div className="cell-title">{c.name}</div>
                      {c.email ? <div className="cell-sub">{c.email}</div> : null}
                    </td>
                    <td className="num">{c.phone}</td>
                    <td className="num">{c.nic || "—"}</td>
                    <td className="right num">{c.purchases}</td>
                    <td className="right num">{c.totalSpentLKR ? lkr(c.totalSpentLKR) : "—"}</td>
                    <td>{c.lastPurchaseAt ? date(c.lastPurchaseAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formFor ? (
        <CustomerForm
          customer={formFor === "new" ? null : formFor}
          onClose={() => setFormFor(null)}
          onSaved={() => {
            setFormFor(null);
            load();
          }}
        />
      ) : null}
      {detailId && !formFor ? (
        <CustomerDetail id={detailId} canDelete={canDelete} onClose={() => setDetailId(null)} onEdit={(c) => setFormFor(c)} onChanged={load} />
      ) : null}
    </div>
  );
}
