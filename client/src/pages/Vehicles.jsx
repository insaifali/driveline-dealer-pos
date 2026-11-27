import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon";
import { ConfirmDialog, Empty, ErrorBox, Modal, MoneyInput, Plate, Spinner, VehicleStatus, toast } from "../components/ui";
import {
  createCategory,
  createVehicle,
  deleteCategory,
  deleteVehicle,
  getVehicle,
  getVehicleSummary,
  listCategories,
  listVehicles,
  setVehicleStatus,
  updateCategory,
  updateVehicle,
} from "../lib/api";
import { CONDITION_LABELS, FUEL_LABELS, TRANSMISSION_LABELS } from "../lib/constants";
import { date, km, lkr, lkrShort, toNum } from "../lib/format";
import { useAuthStore } from "../store/authStore";

const STATUS_FILTERS = [
  { value: "IN_STOCK", label: "In stock" },
  { value: "AVAILABLE", label: "Available" },
  { value: "RESERVED", label: "Reserved" },
  { value: "SOLD", label: "Sold" },
  { value: "", label: "All" },
];

const daysSince = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);

/* ---------- Add / edit form ---------------------------------------------- */

function VehicleForm({ vehicle, categories, onClose, onSaved }) {
  const isEdit = !!vehicle;
  const [form, setForm] = useState(() => ({
    stockNo: vehicle?.stockNo || "",
    categoryId: vehicle?.categoryId || categories[0]?.id || "",
    make: vehicle?.make || "",
    model: vehicle?.model || "",
    variant: vehicle?.variant || "",
    year: vehicle?.year || new Date().getFullYear(),
    color: vehicle?.color || "",
    condition: vehicle?.condition || "RECONDITIONED",
    fuelType: vehicle?.fuelType || "PETROL",
    transmission: vehicle?.transmission || "AUTO",
    mileageKm: vehicle?.mileageKm ?? "",
    chassisNo: vehicle?.chassisNo || "",
    engineNo: vehicle?.engineNo || "",
    regNo: vehicle?.regNo || "",
    costPriceLKR: vehicle ? String(toNum(vehicle.costPriceLKR) || "") : "",
    priceLKR: vehicle ? String(toNum(vehicle.priceLKR)) : "",
    notes: vehicle?.notes || "",
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

  const margin = toNum(form.priceLKR) - toNum(form.costPriceLKR);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const body = { ...form, mileageKm: form.mileageKm === "" ? 0 : form.mileageKm };
      const saved = isEdit ? await updateVehicle(vehicle.id, body) : await createVehicle(body);
      toast.success(isEdit ? "Vehicle updated" : `${saved.make} ${saved.model} added as ${saved.stockNo}`);
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit ? `Edit ${vehicle.stockNo}` : "Add vehicle to stock"}
      subtitle={isEdit ? undefined : "Fields marked * are required."}
      onClose={onClose}
      size="wide"
      busy={saving}
    >
      <form onSubmit={submit}>
        <div className="modal-body stack">
          <div className="form-grid-3">
            <label className="field">
              <span>Make *</span>
              <input className="input" value={form.make} onChange={set("make")} placeholder="Toyota" required autoFocus />
            </label>
            <label className="field">
              <span>Model *</span>
              <input className="input" value={form.model} onChange={set("model")} placeholder="Aqua" required />
            </label>
            <label className="field">
              <span>Variant / grade</span>
              <input className="input" value={form.variant} onChange={set("variant")} placeholder="G Grade" />
            </label>
            <label className="field">
              <span>Vehicle type *</span>
              <select className="select" value={form.categoryId} onChange={set("categoryId")} required>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Year *</span>
              <input className="input" type="number" min="1950" max={new Date().getFullYear() + 1} value={form.year} onChange={set("year")} required />
            </label>
            <label className="field">
              <span>Colour</span>
              <input className="input" value={form.color} onChange={set("color")} placeholder="Pearl white" />
            </label>
            <label className="field">
              <span>Condition</span>
              <select className="select" value={form.condition} onChange={set("condition")}>
                {Object.entries(CONDITION_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Fuel</span>
              <select className="select" value={form.fuelType} onChange={set("fuelType")}>
                {Object.entries(FUEL_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Gearbox</span>
              <select className="select" value={form.transmission} onChange={set("transmission")}>
                {Object.entries(TRANSMISSION_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-section">Identification</div>
          <div className="form-grid-3">
            <label className="field">
              <span>Chassis number *</span>
              <input className="input" value={form.chassisNo} onChange={set("chassisNo")} required />
            </label>
            <label className="field">
              <span>Engine number</span>
              <input className="input" value={form.engineNo} onChange={set("engineNo")} />
            </label>
            <label className="field">
              <span>Registration no.</span>
              <input className="input" value={form.regNo} onChange={set("regNo")} placeholder="Leave empty if unregistered" />
            </label>
            <label className="field">
              <span>Mileage (km)</span>
              <input className="input" type="number" min="0" value={form.mileageKm} onChange={set("mileageKm")} placeholder="0" />
            </label>
            <label className="field">
              <span>Stock number</span>
              <input className="input" value={form.stockNo} onChange={set("stockNo")} placeholder={isEdit ? "" : "Created automatically"} />
            </label>
          </div>

          <div className="form-section">Pricing</div>
          <div className="form-grid-3">
            <label className="field">
              <span>Cost price (LKR)</span>
              <MoneyInput value={form.costPriceLKR} onChange={set("costPriceLKR")} />
              <small>Only managers see this</small>
            </label>
            <label className="field">
              <span>Selling price (LKR) *</span>
              <MoneyInput value={form.priceLKR} onChange={set("priceLKR")} required />
            </label>
            <div className="field">
              <span>Margin</span>
              <div className="num" style={{ fontSize: 18, fontWeight: 700, paddingTop: 6, color: margin < 0 ? "var(--stop)" : "var(--go)" }}>
                {toNum(form.priceLKR) ? lkr(margin) : "—"}
              </div>
            </div>
          </div>
          <label className="field">
            <span>Notes</span>
            <textarea className="textarea" value={form.notes} onChange={set("notes")} placeholder="Service history, extras, known issues…" />
          </label>
          {error ? <ErrorBox>{error}</ErrorBox> : null}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save changes" : "Add vehicle"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Detail view -------------------------------------------------- */

function VehicleDetail({ id, canManage, onClose, onEdit, onChanged }) {
  const [v, setV] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const load = useCallback(() => {
    getVehicle(id).then(setV).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);

  const toggleReserve = async () => {
    setBusy(true);
    try {
      const next = v.status === "RESERVED" ? "AVAILABLE" : "RESERVED";
      await setVehicleStatus(v.id, next);
      toast.success(next === "RESERVED" ? "Vehicle reserved" : "Reservation released");
      load();
      onChanged();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    setDeleteError("");
    try {
      await deleteVehicle(v.id);
      toast.success("Vehicle deleted");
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
      title={v ? `${v.year} ${v.make} ${v.model}` : "Vehicle"}
      subtitle={v ? [v.variant, v.category?.name].filter(Boolean).join(", ") : ""}
      onClose={onClose}
      size="wide"
      footer={
        v ? (
          <>
            {canManage && v.status !== "SOLD" ? (
              <button className="btn btn-ghost" style={{ color: "var(--stop)" }} onClick={() => setConfirmDelete(true)}>
                <Icon name="trash" size={16} /> Delete
              </button>
            ) : null}
            <div className="grow" />
            {v.status !== "SOLD" ? (
              <button className="btn" onClick={toggleReserve} disabled={busy}>
                <Icon name="bookmark" size={16} />
                {v.status === "RESERVED" ? "Release reservation" : "Reserve"}
              </button>
            ) : null}
            {canManage ? (
              <button className="btn btn-dark" onClick={() => onEdit(v)}>
                <Icon name="edit" size={16} /> Edit
              </button>
            ) : null}
          </>
        ) : null
      }
    >
      <div className="modal-body stack">
        {error ? <ErrorBox>{error}</ErrorBox> : null}
        {!v && !error ? <Spinner /> : null}
        {v ? (
          <>
            <div className="row-wrap" style={{ justifyContent: "space-between" }}>
              <div className="row">
                <Plate large>{v.stockNo}</Plate>
                {v.regNo ? <Plate large white>{v.regNo}</Plate> : null}
                <VehicleStatus status={v.status} />
              </div>
              <div className="price" style={{ fontSize: 26 }}>
                <small>LKR</small>
                {toNum(v.priceLKR).toLocaleString("en-LK")}
              </div>
            </div>
            <div className="kv">
              <div><span>Condition</span><strong>{CONDITION_LABELS[v.condition]}</strong></div>
              <div><span>Mileage</span><strong className="num">{km(v.mileageKm)}</strong></div>
              <div><span>Fuel / gearbox</span><strong>{FUEL_LABELS[v.fuelType]}, {TRANSMISSION_LABELS[v.transmission]}</strong></div>
              <div><span>Colour</span><strong>{v.color || "—"}</strong></div>
              <div><span>Chassis</span><strong className="num">{v.chassisNo}</strong></div>
              <div><span>Engine</span><strong className="num">{v.engineNo || "—"}</strong></div>
              {canManage ? (
                <>
                  <div><span>Cost price</span><strong className="num">{lkr(v.costPriceLKR)}</strong></div>
                  <div><span>Margin</span><strong className="num">{lkr(toNum(v.priceLKR) - toNum(v.costPriceLKR))}</strong></div>
                </>
              ) : null}
              <div><span>In stock since</span><strong>{date(v.createdAt)} ({daysSince(v.createdAt)} days)</strong></div>
            </div>
            {v.notes ? <p className="muted" style={{ whiteSpace: "pre-wrap" }}>{v.notes}</p> : null}
            <div>
              <div className="form-section" style={{ marginBottom: 4 }}>History</div>
              <ul className="timeline">
                {v.logs.map((l) => (
                  <li key={l.id}>
                    <time>{date(l.loggedAt)}</time>
                    <div>
                      <strong>{l.action.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</strong>
                      {l.note ? <span className="muted"> — {l.note}</span> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
      </div>
      {confirmDelete ? (
        <ConfirmDialog
          title="Delete this vehicle?"
          message="It will be removed from stock permanently. Vehicles that have been sold can't be deleted."
          confirmLabel="Delete vehicle"
          busy={busy}
          error={deleteError}
          onConfirm={doDelete}
          onClose={() => setConfirmDelete(false)}
        />
      ) : null}
    </Modal>
  );
}

/* ---------- Vehicle types ------------------------------------------------- */

function TypesManager({ categories, onClose, onChanged }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");

  const run = async (fn) => {
    setError("");
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Modal title="Vehicle types" subtitle="Used to group stock (Car, SUV, Van …)." onClose={onClose} size="sm">
      <div className="modal-body stack">
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) run(async () => { await createCategory(name.trim()); setName(""); });
          }}
        >
          <input className="input" placeholder="New type, e.g. Lorry" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-dark" type="submit">Add</button>
        </form>
        {error ? <ErrorBox>{error}</ErrorBox> : null}
        <div className="list-rows">
          {categories.map((c) => (
            <div key={c.id}>
              {editing?.id === c.id ? (
                <form
                  className="row grow"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => { await updateCategory(c.id, editing.name); setEditing(null); });
                  }}
                >
                  <input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus />
                  <button className="btn btn-sm" type="submit">Save</button>
                </form>
              ) : (
                <>
                  <span>
                    {c.name} <span className="muted small">({c._count?.vehicles ?? 0})</span>
                  </span>
                  <span className="row" style={{ gap: 2 }}>
                    <button className="icon-btn" aria-label={`Rename ${c.name}`} onClick={() => setEditing({ id: c.id, name: c.name })}>
                      <Icon name="edit" size={16} />
                    </button>
                    <button className="icon-btn" aria-label={`Delete ${c.name}`} onClick={() => run(() => deleteCategory(c.id))}>
                      <Icon name="trash" size={16} />
                    </button>
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Page ---------------------------------------------------------- */

export default function Vehicles() {
  const canManage = useAuthStore((s) => s.hasRole("MANAGER"));
  const [vehicles, setVehicles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("IN_STOCK");
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [formFor, setFormFor] = useState(null); // null | "new" | vehicle
  const [detailId, setDetailId] = useState(null);
  const [showTypes, setShowTypes] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [v, c, s] = await Promise.all([
        listVehicles({ status, categoryId, search: search.trim() }),
        listCategories(),
        getVehicleSummary(),
      ]);
      setVehicles(v);
      setCategories(c);
      setSummary(s);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [status, categoryId, search]);

  useEffect(() => {
    const id = setTimeout(loadAll, 200);
    return () => clearTimeout(id);
  }, [loadAll]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Vehicle stock</h1>
          <p>
            {summary
              ? `${summary.available} available, ${summary.reserved} reserved — ${lkrShort(summary.stockValueLKR)} at selling price`
              : "Everything on the lot and what has been sold."}
          </p>
        </div>
        {canManage ? (
          <div className="row">
            <button className="btn" onClick={() => setShowTypes(true)}>
              <Icon name="layers" size={16} /> Vehicle types
            </button>
            <button className="btn btn-primary" onClick={() => setFormFor("new")} disabled={!categories.length}>
              <Icon name="plus" size={16} /> Add vehicle
            </button>
          </div>
        ) : null}
      </div>

      <div className="row-wrap" style={{ marginBottom: 14 }}>
        <div className="segmented" role="tablist" aria-label="Status">
          {STATUS_FILTERS.map((f) => (
            <button key={f.label} className={status === f.value ? "on" : ""} onClick={() => setStatus(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        <select className="select" style={{ width: 170 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Vehicle type">
          <option value="">All types</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="input-icon grow" style={{ minWidth: 220 }}>
          <Icon name="search" size={16} />
          <input className="input" placeholder="Search make, model, stock, reg. or chassis no." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="panel">
        {loading ? (
          <Spinner />
        ) : error ? (
          <div className="panel-body"><ErrorBox>{error}</ErrorBox></div>
        ) : vehicles.length === 0 ? (
          <Empty
            title="No vehicles here"
            action={canManage && status !== "SOLD" ? <button className="btn btn-primary" onClick={() => setFormFor("new")}><Icon name="plus" size={16} /> Add vehicle</button> : null}
          >
            {search || categoryId ? "Nothing matches these filters." : "Vehicles you add to stock appear here."}
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Stock no.</th>
                  <th>Vehicle</th>
                  <th>Condition</th>
                  <th className="right">Mileage</th>
                  <th>Status</th>
                  <th className="right">Days in stock</th>
                  {canManage ? <th className="right">Cost</th> : null}
                  <th className="right">Price</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id} className="clickable" onClick={() => setDetailId(v.id)}>
                    <td><Plate>{v.stockNo}</Plate></td>
                    <td>
                      <div className="cell-title">{v.year} {v.make} {v.model}</div>
                      <div className="cell-sub">{[v.variant, v.color, v.regNo].filter(Boolean).join(", ")}</div>
                    </td>
                    <td>{CONDITION_LABELS[v.condition]}</td>
                    <td className="right num">{km(v.mileageKm)}</td>
                    <td><VehicleStatus status={v.status} /></td>
                    <td className="right num">{v.status === "SOLD" ? "—" : daysSince(v.createdAt)}</td>
                    {canManage ? <td className="right num muted">{lkr(v.costPriceLKR)}</td> : null}
                    <td className="right num" style={{ fontWeight: 600 }}>{lkr(v.priceLKR)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formFor ? (
        <VehicleForm
          vehicle={formFor === "new" ? null : formFor}
          categories={categories}
          onClose={() => setFormFor(null)}
          onSaved={() => {
            setFormFor(null);
            loadAll();
          }}
        />
      ) : null}
      {detailId && !formFor ? (
        <VehicleDetail
          id={detailId}
          canManage={canManage}
          onClose={() => setDetailId(null)}
          onEdit={(v) => setFormFor(v)}
          onChanged={loadAll}
        />
      ) : null}
      {showTypes ? <TypesManager categories={categories} onClose={() => setShowTypes(false)} onChanged={loadAll} /> : null}
    </div>
  );
}
