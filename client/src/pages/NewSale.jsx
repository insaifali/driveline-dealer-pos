import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../components/Icon";
import VehicleCard from "../components/VehicleCard";
import InvoiceModal from "../components/InvoiceModal";
import { Empty, ErrorBox, MoneyInput, Plate, Spinner, toast } from "../components/ui";
import { createSale, listCategories, listCustomers, listVehicles } from "../lib/api";
import {
  ADD_ON_PRESETS,
  CONDITION_LABELS,
  LEASING_COMPANIES,
  PAYMENT_METHODS,
  SALES_MAX_DISCOUNT_PERCENT,
} from "../lib/constants";
import { lkr, toNum } from "../lib/format";
import { useAuthStore } from "../store/authStore";

const EMPTY_CUSTOMER = { name: "", phone: "", nic: "", address: "" };

function freshDeal() {
  return {
    customer: null, // existing customer object
    newCustomer: null, // { name, phone, nic, address } when adding a new one
    addOns: [],
    discount: "",
    tradeIn: "",
    tradeInDetails: "",
    method: "CASH",
    received: "",
    reference: "",
    downPayment: "",
    financeCompany: "",
    notes: "",
  };
}

/* ---------- Customer picker ---------------------------------------------- */

function CustomerPicker({ deal, setDeal }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const id = setTimeout(async () => {
      try {
        setResults(await listCustomers(query.trim() || undefined));
      } catch {
        setResults([]);
      }
    }, 200);
    return () => clearTimeout(id);
  }, [query, open]);

  useEffect(() => {
    const onDoc = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (deal.customer) {
    const c = deal.customer;
    return (
      <div className="picked">
        <Icon name="user" />
        <div className="grow">
          <div className="cell-title">{c.name}</div>
          <div className="cell-sub">{[c.phone, c.nic].filter(Boolean).join(", ")}</div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setDeal((d) => ({ ...d, customer: null }))}>
          Change
        </button>
      </div>
    );
  }

  if (deal.newCustomer) {
    const nc = deal.newCustomer;
    const set = (k) => (e) => setDeal((d) => ({ ...d, newCustomer: { ...d.newCustomer, [k]: e.target.value } }));
    return (
      <div className="stack" style={{ gap: 8 }}>
        <div className="form-grid" style={{ gap: 8 }}>
          <input className="input span-2" placeholder="Full name *" value={nc.name} onChange={set("name")} autoFocus />
          <input className="input" placeholder="Phone *" value={nc.phone} onChange={set("phone")} />
          <input className="input" placeholder="NIC number" value={nc.nic} onChange={set("nic")} />
          <input className="input span-2" placeholder="Address" value={nc.address} onChange={set("address")} />
        </div>
        <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setDeal((d) => ({ ...d, newCustomer: null }))}>
          Pick an existing customer instead
        </button>
      </div>
    );
  }

  return (
    <div className="picker" ref={boxRef}>
      <div className="input-icon">
        <Icon name="search" size={16} />
        <input
          className="input"
          placeholder="Search name, phone or NIC"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
        />
      </div>
      {open ? (
        <div className="picker-list">
          {results.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setDeal((d) => ({ ...d, customer: c }));
                setOpen(false);
                setQuery("");
              }}
            >
              <div className="cell-title">{c.name}</div>
              <div className="cell-sub">{[c.phone, c.nic].filter(Boolean).join(", ")}</div>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const looksLikePhone = /^[\d\s+()-]{6,}$/.test(query.trim());
              setDeal((d) => ({
                ...d,
                newCustomer: { ...EMPTY_CUSTOMER, [looksLikePhone ? "phone" : "name"]: query.trim() },
              }));
              setOpen(false);
            }}
          >
            <span className="row" style={{ gap: 6, fontWeight: 600 }}>
              <Icon name="plus" size={16} /> Add new customer{query.trim() ? ` "${query.trim()}"` : ""}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Main screen --------------------------------------------------- */

export default function NewSale() {
  const role = useAuthStore((s) => s.user?.role);
  const [vehicles, setVehicles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [condition, setCondition] = useState("all");
  const [selected, setSelected] = useState(null);
  const [deal, setDeal] = useState(freshDeal);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [completedSaleId, setCompletedSaleId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [v, c] = await Promise.all([listVehicles({ status: "IN_STOCK" }), listCategories()]);
      setVehicles(v);
      setCategories(c);
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (type !== "all" && v.categoryId !== type) return false;
      if (condition !== "all" && v.condition !== condition) return false;
      if (!q) return true;
      return [v.make, v.model, v.variant, v.stockNo, v.regNo, v.chassisNo, v.color, String(v.year)]
        .filter(Boolean)
        .some((s) => s.toLowerCase().includes(q));
    });
  }, [vehicles, search, type, condition]);

  const countByType = useMemo(() => {
    const m = {};
    for (const v of vehicles) m[v.categoryId] = (m[v.categoryId] || 0) + 1;
    return m;
  }, [vehicles]);

  // ---- Live totals (the server recalculates and has the final word) ------
  const price = toNum(selected?.priceLKR);
  const addOnsTotal = deal.addOns.reduce((s, a) => s + toNum(a.amount), 0);
  const discount = toNum(deal.discount);
  const tradeIn = toNum(deal.tradeIn);
  const subtotal = price + addOnsTotal - discount;
  const total = Math.max(0, subtotal - tradeIn);
  const discountLimit = Math.round((price * SALES_MAX_DISCOUNT_PERCENT) / 100);
  const change = toNum(deal.received) - total;
  const financed = total - toNum(deal.downPayment);

  const problems = [];
  if (!selected) problems.push("Select a vehicle");
  if (!deal.customer && !(deal.newCustomer?.name.trim() && deal.newCustomer?.phone.trim())) problems.push("Add the customer's name and phone");
  if (discount > price) problems.push("Discount is more than the vehicle price");
  if (role === "SALES" && discount > discountLimit) problems.push(`Discount over ${SALES_MAX_DISCOUNT_PERCENT}% needs a manager`);
  if (tradeIn > 0 && !deal.tradeInDetails.trim()) problems.push("Describe the trade-in vehicle");
  if (tradeIn > subtotal) problems.push("Trade-in is more than the deal amount");
  if (deal.addOns.some((a) => !a.description.trim() || toNum(a.amount) <= 0)) problems.push("Each add-on needs a name and amount");
  if (total > 0) {
    if (deal.method === "CASH" && toNum(deal.received) < total) problems.push("Enter the cash received");
    if (deal.method === "CHEQUE" && !deal.reference.trim()) problems.push("Enter the cheque number");
    if (deal.method === "LEASING") {
      if (!deal.financeCompany.trim()) problems.push("Enter the finance company");
      if (toNum(deal.downPayment) >= total) problems.push("Down payment must be less than the total");
    }
  }

  const selectVehicle = (v) => {
    setError("");
    setSelected((cur) => (cur?.id === v.id ? null : v));
  };

  const resetDeal = () => {
    setSelected(null);
    setDeal(freshDeal());
    setError("");
  };

  const set = (key) => (value) => setDeal((d) => ({ ...d, [key]: value }));

  const completeSale = async () => {
    if (problems.length || saving) return;
    setSaving(true);
    setError("");
    try {
      const sale = await createSale({
        vehicleId: selected.id,
        customer: deal.customer ? { id: deal.customer.id } : deal.newCustomer,
        addOns: deal.addOns.map((a) => ({ description: a.description, amountLKR: toNum(a.amount) })),
        discountLKR: discount,
        tradeInLKR: tradeIn,
        tradeInDetails: deal.tradeInDetails,
        notes: deal.notes,
        payment: {
          method: deal.method,
          receivedLKR: deal.method === "CASH" ? toNum(deal.received) : undefined,
          reference: deal.reference,
          downPaymentLKR: deal.method === "LEASING" ? toNum(deal.downPayment) : undefined,
          financeCompany: deal.method === "LEASING" ? deal.financeCompany : undefined,
        },
      });
      setVehicles((list) => list.filter((v) => v.id !== selected.id));
      resetDeal();
      setCompletedSaleId(sale.id);
      toast.success(`Sale ${sale.invoiceNo} completed`);
    } catch (e) {
      setError(e.message);
      if (e.status === 409) load(); // vehicle no longer available — refresh stock
    } finally {
      setSaving(false);
    }
  };

  const method = PAYMENT_METHODS.find((m) => m.value === deal.method);

  return (
    <div className="desk">
      {/* -------- Stock browser -------- */}
      <section className="desk-stock">
        <div className="desk-toolbar">
          <div className="input-icon">
            <Icon name="search" size={16} />
            <input
              className="input"
              placeholder="Search make, model, stock no., reg. no. or chassis"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select" style={{ width: 170 }} value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Condition">
            <option value="all">Any condition</option>
            {Object.entries(CONDITION_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="type-tabs" role="tablist" aria-label="Vehicle type">
          <button className={type === "all" ? "on" : ""} onClick={() => setType("all")}>
            All<span className="count">{vehicles.length}</span>
          </button>
          {categories
            .filter((c) => countByType[c.id])
            .map((c) => (
              <button key={c.id} className={type === c.id ? "on" : ""} onClick={() => setType(c.id)}>
                {c.name}
                <span className="count">{countByType[c.id]}</span>
              </button>
            ))}
        </div>

        {loading ? (
          <Spinner />
        ) : loadError ? (
          <ErrorBox>{loadError}</ErrorBox>
        ) : filtered.length === 0 ? (
          <Empty title={vehicles.length ? "No vehicles match" : "No vehicles in stock"}>
            {vehicles.length
              ? "Try a different search or clear the filters."
              : "Add vehicles on the Vehicle stock page, then come back here to sell them."}
          </Empty>
        ) : (
          <div className="vehicle-grid">
            {filtered.map((v) => (
              <VehicleCard key={v.id} vehicle={v} selected={selected?.id === v.id} onSelect={selectVehicle} />
            ))}
          </div>
        )}
      </section>

      {/* -------- Deal sheet -------- */}
      <aside className="deal" aria-label="Deal sheet">
        <div className="deal-head">
          <h2>Deal sheet</h2>
          {selected || deal.customer || deal.newCustomer ? (
            <button className="btn btn-ghost btn-sm" onClick={resetDeal}>
              Clear
            </button>
          ) : null}
        </div>

        <div className="deal-body">
          <div className="deal-block">
            <div className="deal-label">Vehicle</div>
            {selected ? (
              <div className="deal-vehicle">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <Plate white={!!selected.regNo}>{selected.regNo || selected.stockNo}</Plate>
                  <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>
                    Remove
                  </button>
                </div>
                <div className="vcard-title" style={{ marginTop: 8 }}>
                  <span className="yr">{selected.year}</span>
                  {selected.make} {selected.model}
                </div>
                <div className="cell-sub">Chassis {selected.chassisNo}</div>
                {selected.status === "RESERVED" ? (
                  <div className="small" style={{ color: "var(--hold)", marginTop: 6 }}>
                    This vehicle is reserved. Check it is for this customer before selling.
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="deal-placeholder">Pick a vehicle from the stock on the left.</div>
            )}
          </div>

          <div className="deal-block">
            <div className="deal-label">Customer</div>
            <CustomerPicker deal={deal} setDeal={setDeal} />
          </div>

          <div className="deal-block">
            <div className="deal-label">Add-ons</div>
            {deal.addOns.map((a, i) => (
              <div className="line-item" key={a.key}>
                <input
                  className="input"
                  value={a.description}
                  placeholder="Description"
                  onChange={(e) =>
                    setDeal((d) => ({ ...d, addOns: d.addOns.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) }))
                  }
                />
                <MoneyInput
                  value={a.amount}
                  aria-label="Amount"
                  onChange={(val) => setDeal((d) => ({ ...d, addOns: d.addOns.map((x, j) => (j === i ? { ...x, amount: val } : x)) }))}
                />
                <button className="icon-btn" aria-label="Remove add-on" onClick={() => setDeal((d) => ({ ...d, addOns: d.addOns.filter((_, j) => j !== i) }))}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
            <div className="preset-row">
              {ADD_ON_PRESETS.filter((p) => !deal.addOns.some((a) => a.description === p)).map((p) => (
                <button key={p} type="button" onClick={() => setDeal((d) => ({ ...d, addOns: [...d.addOns, { key: Math.random(), description: p, amount: "" }] }))}>
                  <Icon name="plus" size={12} />
                  {p}
                </button>
              ))}
              <button type="button" onClick={() => setDeal((d) => ({ ...d, addOns: [...d.addOns, { key: Math.random(), description: "", amount: "" }] }))}>
                <Icon name="plus" size={12} />
                Other
              </button>
            </div>
          </div>

          <div className="form-grid" style={{ gap: 10 }}>
            <label className="field">
              <span>Discount (LKR)</span>
              <MoneyInput value={deal.discount} onChange={set("discount")} />
              {role === "SALES" && price > 0 ? <small>Up to {lkr(discountLimit)} without a manager</small> : null}
            </label>
            <label className="field">
              <span>Trade-in value (LKR)</span>
              <MoneyInput value={deal.tradeIn} onChange={set("tradeIn")} />
            </label>
            {tradeIn > 0 ? (
              <label className="field span-2">
                <span>Trade-in vehicle</span>
                <input className="input" placeholder="e.g. 2012 Toyota Axio, CAB-1234" value={deal.tradeInDetails} onChange={(e) => set("tradeInDetails")(e.target.value)} />
              </label>
            ) : null}
          </div>

          <div className="deal-block">
            <div className="deal-label">
              Payment <span className="small muted" style={{ fontWeight: 400 }}>{method?.hint}</span>
            </div>
            <div className="pay-methods">
              {PAYMENT_METHODS.map((m) => (
                <button key={m.value} type="button" className={deal.method === m.value ? "on" : ""} onClick={() => set("method")(m.value)} aria-pressed={deal.method === m.value}>
                  <Icon name={m.icon} size={18} />
                  {m.label}
                </button>
              ))}
            </div>
            <div className="form-grid" style={{ gap: 10, marginTop: 10 }}>
              {deal.method === "CASH" ? (
                <label className="field span-2">
                  <span>Cash received (LKR)</span>
                  <div className="row">
                    <MoneyInput value={deal.received} onChange={set("received")} />
                    <button className="btn btn-sm" type="button" onClick={() => set("received")(String(total))} disabled={!total}>
                      Exact
                    </button>
                  </div>
                  {toNum(deal.received) > 0 ? (
                    <small style={{ color: change < 0 ? "var(--stop)" : "var(--go)", fontWeight: 600 }}>
                      {change < 0 ? `Short by ${lkr(-change)}` : `Change to give: ${lkr(change)}`}
                    </small>
                  ) : null}
                </label>
              ) : null}
              {deal.method === "CARD" ? (
                <label className="field span-2">
                  <span>Approval code</span>
                  <input className="input" value={deal.reference} onChange={(e) => set("reference")(e.target.value)} placeholder="From the card machine slip" />
                </label>
              ) : null}
              {deal.method === "BANK_TRANSFER" ? (
                <label className="field span-2">
                  <span>Bank reference</span>
                  <input className="input" value={deal.reference} onChange={(e) => set("reference")(e.target.value)} placeholder="Optional — can be added when confirmed" />
                </label>
              ) : null}
              {deal.method === "CHEQUE" ? (
                <label className="field span-2">
                  <span>Cheque number and bank</span>
                  <input className="input" value={deal.reference} onChange={(e) => set("reference")(e.target.value)} placeholder="e.g. 004512, Commercial Bank" />
                </label>
              ) : null}
              {deal.method === "LEASING" ? (
                <>
                  <label className="field span-2">
                    <span>Finance company</span>
                    <input className="input" list="leasing-companies" value={deal.financeCompany} onChange={(e) => set("financeCompany")(e.target.value)} />
                    <datalist id="leasing-companies">
                      {LEASING_COMPANIES.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </label>
                  <label className="field">
                    <span>Down payment (LKR)</span>
                    <MoneyInput value={deal.downPayment} onChange={set("downPayment")} />
                  </label>
                  <label className="field">
                    <span>Facility no.</span>
                    <input className="input" value={deal.reference} onChange={(e) => set("reference")(e.target.value)} placeholder="Optional" />
                  </label>
                  <small className="span-2 muted">
                    Amount to be financed: <strong className="num">{lkr(Math.max(0, financed))}</strong>
                  </small>
                </>
              ) : null}
            </div>
          </div>

          <label className="field">
            <span>Notes for the invoice file</span>
            <textarea className="textarea" rows={2} value={deal.notes} onChange={(e) => set("notes")(e.target.value)} placeholder="Optional" />
          </label>
        </div>

        <div className="totals">
          <div className="totals-row">
            <span>Vehicle price</span>
            <span className="num">{lkr(price)}</span>
          </div>
          {addOnsTotal > 0 ? (
            <div className="totals-row">
              <span>Add-ons</span>
              <span className="num">{lkr(addOnsTotal)}</span>
            </div>
          ) : null}
          {discount > 0 ? (
            <div className="totals-row minus">
              <span>Discount</span>
              <span className="num">− {lkr(discount)}</span>
            </div>
          ) : null}
          {tradeIn > 0 ? (
            <div className="totals-row minus">
              <span>Trade-in</span>
              <span className="num">− {lkr(tradeIn)}</span>
            </div>
          ) : null}
          <div className="totals-grand">
            <span>Total to pay</span>
            <span className="price">
              <small>LKR</small>
              {total.toLocaleString("en-LK")}
            </span>
          </div>
          {error ? (
            <div style={{ marginBottom: 10 }}>
              <ErrorBox>{error}</ErrorBox>
            </div>
          ) : null}
          <button className="btn btn-primary btn-lg btn-block" onClick={completeSale} disabled={problems.length > 0 || saving} title={problems[0] || ""}>
            {saving ? "Saving sale…" : problems.length ? problems[0] : "Complete sale"}
            {!saving && !problems.length ? <Icon name="check" /> : null}
          </button>
        </div>
      </aside>

      {completedSaleId ? (
        <InvoiceModal
          saleId={completedSaleId}
          justCompleted
          onClose={() => setCompletedSaleId(null)}
          onNewSale={() => setCompletedSaleId(null)}
        />
      ) : null}
    </div>
  );
}
