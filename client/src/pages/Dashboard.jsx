import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icon";
import BarChart from "../components/BarChart";
import InvoiceModal from "../components/InvoiceModal";
import { Empty, ErrorBox, Plate, SaleStatus, Spinner, toast } from "../components/ui";
import { getDashboard, refreshInsight } from "../lib/api";
import { PAYMENT_LABELS } from "../lib/constants";
import { date, dateTime, lkr, lkrShort } from "../lib/format";

const MIX_COLORS = {
  CASH: "#1e8a5a",
  CARD: "#2f6bd8",
  BANK_TRANSFER: "#13203a",
  CHEQUE: "#8591a3",
  LEASING: "#f4c430",
};

function Tile({ icon, label, value, foot, lead }) {
  return (
    <div className={`tile ${lead ? "tile-lead" : ""}`}>
      <div className="tile-label">
        <Icon name={icon} size={16} />
        {label}
      </div>
      <div className="tile-value">{value}</div>
      {foot ? <div className="tile-foot">{foot}</div> : null}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [trend, setTrend] = useState("monthly");
  const [openId, setOpenId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await getDashboard());
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const regenerate = async () => {
    setRefreshing(true);
    try {
      const insight = await refreshInsight();
      setData((d) => ({ ...d, aiInsight: insight }));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRefreshing(false);
    }
  };

  if (error) {
    return (
      <div className="page">
        <ErrorBox>{error}</ErrorBox>
      </div>
    );
  }
  if (!data) return <Spinner />;

  const s = data.summary;
  const month = new Date().toLocaleDateString("en-LK", { month: "long" });
  const trendData =
    trend === "monthly"
      ? data.monthlyTrend.map((m) => ({ label: m.label, value: m.units }))
      : data.dailyTrend.map((d) => ({ label: d.label, value: d.valueLKR }));
  const insightLines = data.aiInsight?.narrative
    ? data.aiInsight.narrative.split(/\n+/).map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim()).filter(Boolean)
    : [];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p>How the showroom is doing in {month}.</p>
        </div>
        <button className="btn" onClick={load}>
          <Icon name="refresh" size={16} /> Refresh
        </button>
      </div>

      <div className="tiles">
        <Tile lead icon="sale" label={`Vehicles sold in ${month}`} value={s.monthUnits} foot={`${s.todayUnits} today, ${lkrShort(s.todayValueLKR)}`} />
        <Tile icon="receipt" label="Sales value this month" value={lkrShort(s.monthValueLKR)} foot={`${lkrShort(s.monthCollectedLKR)} collected so far`} />
        <Tile icon="tag" label="Gross profit this month" value={lkrShort(s.monthGrossProfitLKR)} foot="Vehicle price − discount − cost" />
        <Tile
          icon="clock"
          label="Payments to collect"
          value={lkrShort(data.pendingPayments.valueLKR)}
          foot={`${data.pendingPayments.count} sale${data.pendingPayments.count === 1 ? "" : "s"} waiting`}
        />
      </div>

      <div className="dash-grid">
        <section className="panel col-8">
          <div className="panel-head">
            <h2>{trend === "monthly" ? "Vehicles sold per month" : "Sales value, last 7 days (LKR)"}</h2>
            <div className="segmented">
              <button className={trend === "monthly" ? "on" : ""} onClick={() => setTrend("monthly")}>6 months</button>
              <button className={trend === "daily" ? "on" : ""} onClick={() => setTrend("daily")}>7 days</button>
            </div>
          </div>
          <div className="panel-body">
            <BarChart data={trendData} format={trend === "monthly" ? (v) => String(v) : lkrShort} />
          </div>
        </section>

        <section className="panel col-4">
          <div className="panel-head">
            <h2>Stock on the lot</h2>
          </div>
          <div className="panel-body">
            <div className="row" style={{ gap: 24, marginBottom: 14 }}>
              <div>
                <div className="tile-value" style={{ marginTop: 0 }}>{data.stock.available}</div>
                <div className="small muted">available</div>
              </div>
              <div>
                <div className="tile-value" style={{ marginTop: 0 }}>{data.stock.reserved}</div>
                <div className="small muted">reserved</div>
              </div>
            </div>
            <div className="list-rows">
              <div>
                <span className="muted">Value at selling price</span>
                <strong className="num">{lkr(data.stock.valueLKR)}</strong>
              </div>
              <div>
                <span className="muted">Money tied up (cost)</span>
                <strong className="num">{lkr(data.stock.costLKR)}</strong>
              </div>
              <div>
                <span className="muted">Possible margin</span>
                <strong className="num">{lkr(data.stock.valueLKR - data.stock.costLKR)}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="panel col-6">
          <div className="panel-head">
            <h2>Payments to collect</h2>
            <span className="small muted">Oldest first</span>
          </div>
          {data.pendingPayments.items.length === 0 ? (
            <Empty icon="check" title="Nothing waiting">Every sale has been paid in full.</Empty>
          ) : (
            <table className="table">
              <tbody>
                {data.pendingPayments.items.map((p) => (
                  <tr key={p.id} className="clickable" onClick={() => setOpenId(p.id)}>
                    <td>
                      <div className="cell-title">{p.customer}</div>
                      <div className="cell-sub">{p.invoiceNo}, {p.vehicle}</div>
                    </td>
                    <td>
                      {p.financeCompany || PAYMENT_LABELS[p.method]}
                      <div className="cell-sub" style={{ color: p.daysWaiting > 14 ? "var(--stop)" : undefined }}>
                        {p.daysWaiting === 0 ? "today" : `${p.daysWaiting} day${p.daysWaiting === 1 ? "" : "s"} waiting`}
                      </div>
                    </td>
                    <td className="right num" style={{ fontWeight: 600 }}>{lkr(p.amountLKR)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel col-6">
          <div className="panel-head">
            <h2>Slow-moving stock</h2>
            <span className="small muted">In stock {data.agingDays}+ days</span>
          </div>
          {data.agingStock.length === 0 ? (
            <Empty icon="car" title="No slow movers">Every vehicle has been in stock less than {data.agingDays} days.</Empty>
          ) : (
            <table className="table">
              <tbody>
                {data.agingStock.map((v) => (
                  <tr key={v.id}>
                    <td><Plate>{v.stockNo}</Plate></td>
                    <td className="cell-title">{v.name}</td>
                    <td className="num" style={{ color: v.daysInStock >= data.agingDays * 1.5 ? "var(--stop)" : "var(--hold)", fontWeight: 600 }}>
                      {v.daysInStock} days
                    </td>
                    <td className="right num">{lkr(v.priceLKR)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel col-4">
          <div className="panel-head">
            <h2>How customers paid in {month}</h2>
          </div>
          <div className="panel-body">
            {data.paymentMix.length === 0 ? (
              <p className="muted">No sales yet this month.</p>
            ) : (
              <>
                <div className="mix-bar">
                  {data.paymentMix.map((m) => (
                    <span key={m.method} style={{ width: `${m.percentage}%`, background: MIX_COLORS[m.method] || "#999" }} title={`${PAYMENT_LABELS[m.method]} ${m.percentage}%`} />
                  ))}
                </div>
                <div className="list-rows">
                  {data.paymentMix.map((m) => (
                    <div key={m.method}>
                      <span className="row" style={{ gap: 8 }}>
                        <span className="swatch" style={{ background: MIX_COLORS[m.method] || "#999" }} />
                        {PAYMENT_LABELS[m.method] || m.method}
                        <span className="muted small">({m.count})</span>
                      </span>
                      <span className="num">{m.percentage}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        <section className="panel col-4">
          <div className="panel-head">
            <h2>Best-selling models</h2>
            <span className="small muted">6 months</span>
          </div>
          <div className="panel-body">
            {data.topModels.length === 0 ? (
              <p className="muted">No sales yet.</p>
            ) : (
              <div className="list-rows">
                {data.topModels.map((m) => (
                  <div key={m.name}>
                    <span>{m.name}</span>
                    <strong className="num">{m.units}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel col-4 insight">
          <div className="panel-head">
            <h2 className="row" style={{ gap: 8 }}>
              <Icon name="sparkle" size={16} /> AI suggestions
            </h2>
            {data.aiApiKeyConfigured ? (
              <button className="btn btn-sm" onClick={regenerate} disabled={refreshing}>
                {refreshing ? "Thinking…" : insightLines.length ? "Refresh" : "Generate"}
              </button>
            ) : null}
          </div>
          <div className="panel-body">
            {insightLines.length ? (
              <>
                <ul className="insight-lines">
                  {insightLines.map((l, i) => (
                    <li key={i}>
                      <Icon name="arrowUpRight" size={15} />
                      <span>{l}</span>
                    </li>
                  ))}
                </ul>
                <p className="small muted" style={{ marginTop: 10 }}>Written {dateTime(data.aiInsight.generatedAt)}</p>
              </>
            ) : data.aiApiKeyConfigured ? (
              <p className="muted">Click Generate for three suggestions based on this month's numbers.</p>
            ) : (
              <p className="muted">
                Optional: add an <code>ANTHROPIC_API_KEY</code> to the <code>.env</code> file and restart to get AI-written suggestions here.
              </p>
            )}
          </div>
        </section>

        <section className="panel col-12">
          <div className="panel-head">
            <h2>Latest sales</h2>
          </div>
          {data.recentSales.length === 0 ? (
            <Empty icon="receipt" title="No sales yet">Sales you complete on the New sale screen show up here.</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {data.recentSales.map((r) => (
                    <tr key={r.id} className="clickable" onClick={() => setOpenId(r.id)}>
                      <td className="num cell-title">{r.invoiceNo}</td>
                      <td>{date(r.createdAt)}</td>
                      <td>{r.customer}</td>
                      <td>{r.vehicle}</td>
                      <td>{PAYMENT_LABELS[r.method] || "—"}</td>
                      <td><SaleStatus status={r.status} /></td>
                      <td className="right num" style={{ fontWeight: 600 }}>{lkr(r.totalLKR)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {openId ? <InvoiceModal saleId={openId} manage onClose={() => setOpenId(null)} onChanged={load} /> : null}
    </div>
  );
}
