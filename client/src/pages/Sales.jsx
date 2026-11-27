import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon";
import InvoiceModal from "../components/InvoiceModal";
import { Empty, ErrorBox, SaleStatus, Spinner } from "../components/ui";
import { listSales } from "../lib/api";
import { PAYMENT_LABELS } from "../lib/constants";
import { dateTime, lkr } from "../lib/format";
import { useAuthStore } from "../store/authStore";

const PAGE_SIZE = 25;
const STATUS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Awaiting payment" },
  { value: "COMPLETED", label: "Paid" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default function Sales() {
  const isManager = useAuthStore((s) => s.hasRole("MANAGER"));
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await listSales({ skip: page * PAGE_SIZE, take: PAGE_SIZE, status, search: search.trim(), from, to });
      setRows(res.data);
      setTotal(res.pagination?.total ?? res.data.length);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, status, search, from, to]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  // Any filter change goes back to the first page.
  const filter = (setter) => (value) => {
    setter(value);
    setPage(0);
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Sales &amp; invoices</h1>
          <p>Open a sale to reprint the invoice{isManager ? ", confirm a pending payment or cancel it" : ""}.</p>
        </div>
      </div>

      <div className="row-wrap" style={{ marginBottom: 14 }}>
        <div className="segmented" role="tablist" aria-label="Payment status">
          {STATUS.map((s) => (
            <button key={s.label} className={status === s.value ? "on" : ""} onClick={() => filter(setStatus)(s.value)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="input-icon grow" style={{ minWidth: 220 }}>
          <Icon name="search" size={16} />
          <input className="input" placeholder="Invoice no., customer, phone, vehicle or chassis" value={search} onChange={(e) => filter(setSearch)(e.target.value)} />
        </div>
        <label className="row small muted" style={{ gap: 6 }}>
          From
          <input className="input" type="date" value={from} onChange={(e) => filter(setFrom)(e.target.value)} style={{ width: 150 }} />
        </label>
        <label className="row small muted" style={{ gap: 6 }}>
          To
          <input className="input" type="date" value={to} onChange={(e) => filter(setTo)(e.target.value)} style={{ width: 150 }} />
        </label>
      </div>

      <div className="panel">
        {loading ? (
          <Spinner />
        ) : error ? (
          <div className="panel-body"><ErrorBox>{error}</ErrorBox></div>
        ) : rows.length === 0 ? (
          <Empty icon="receipt" title="No sales found">
            {status || search || from || to ? "Try clearing the filters." : "Completed sales appear here with their invoices."}
          </Empty>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Vehicle</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th className="right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.id} className="clickable" onClick={() => setOpenId(s.id)}>
                      <td className="num cell-title">{s.invoiceNo}</td>
                      <td className="small">{dateTime(s.createdAt)}</td>
                      <td>
                        <div className="cell-title">{s.customer.name}</div>
                        <div className="cell-sub num">{s.customer.phone}</div>
                      </td>
                      <td>
                        <div>{s.vehicle.year} {s.vehicle.make} {s.vehicle.model}</div>
                        <div className="cell-sub">{s.vehicle.stockNo}, sold by {s.user?.name}</div>
                      </td>
                      <td>
                        {PAYMENT_LABELS[s.payment?.method] || "—"}
                        {s.payment?.financeCompany ? <div className="cell-sub">{s.payment.financeCompany}</div> : null}
                      </td>
                      <td><SaleStatus status={s.status} /></td>
                      <td className="right num" style={{ fontWeight: 600 }}>{lkr(s.totalLKR)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span>
                {page * PAGE_SIZE + 1}–{Math.min(total, (page + 1) * PAGE_SIZE)} of {total}
              </span>
              <span className="row">
                <button className="btn btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  <Icon name="chevronLeft" size={14} /> Newer
                </button>
                <button className="btn btn-sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
                  Older <Icon name="chevronRight" size={14} />
                </button>
              </span>
            </div>
          </>
        )}
      </div>

      {openId ? <InvoiceModal saleId={openId} manage={isManager} onClose={() => setOpenId(null)} onChanged={load} /> : null}
    </div>
  );
}
