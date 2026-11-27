import { useEffect, useState } from "react";
import Icon from "./Icon";
import { ConfirmDialog, ErrorBox, Modal, SaleStatus, Spinner, toast } from "./ui";
import { cancelSale, getDealerProfile, getSale, printThermalReceipt, settleSale } from "../lib/api";
import { CONDITION_LABELS, FUEL_LABELS, PAYMENT_LABELS, TRANSMISSION_LABELS } from "../lib/constants";
import { dateTime, km, lkr, toNum } from "../lib/format";

/** Full A4 invoice. Printed with the browser's print dialog (or "Save as PDF"). */
const SETTLE_TEXT = {
  BANK_TRANSFER: "Confirm the bank transfer has reached the dealership account.",
  CHEQUE: "Confirm the cheque has cleared.",
  LEASING: "Confirm the finance company has released the loan amount.",
};

/**
 * Full A4 invoice. Printed with the browser's print dialog (or "Save as PDF").
 * With `manage`, managers can also confirm pending payments or cancel the sale.
 */
export default function InvoiceModal({ saleId, onClose, justCompleted = false, onNewSale, manage = false, onChanged }) {
  const [sale, setSale] = useState(null);
  const [dialog, setDialog] = useState(null); // "settle" | "cancel"
  const [dialogInput, setDialogInput] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [dealer, setDealer] = useState(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([getSale(saleId), getDealerProfile()])
      .then(([s, d]) => {
        if (!alive) return;
        setSale(s);
        setDealer(d);
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [saleId]);

  const openDialog = (kind) => {
    setDialog(kind);
    setDialogInput(kind === "settle" ? sale?.payment?.reference || "" : "");
    setDialogError("");
  };

  const runDialog = async () => {
    setDialogBusy(true);
    setDialogError("");
    try {
      const updated = dialog === "settle" ? await settleSale(saleId, dialogInput) : await cancelSale(saleId, dialogInput);
      setSale(updated);
      toast.success(dialog === "settle" ? "Payment marked as received" : "Sale cancelled — vehicle is back in stock");
      setDialog(null);
      onChanged?.();
    } catch (e) {
      setDialogError(e.message);
    } finally {
      setDialogBusy(false);
    }
  };

  const thermal = async () => {
    setPrinting(true);
    try {
      await printThermalReceipt(saleId);
      toast.success("Receipt sent to the receipt printer");
    } catch (e) {
      toast.error(`Receipt printer: ${e.message}`);
    } finally {
      setPrinting(false);
    }
  };

  const p = sale?.payment;
  const v = sale?.vehicle;

  return (
    <Modal
      title={justCompleted ? "Sale completed" : `Invoice ${sale?.invoiceNo || ""}`}
      subtitle={justCompleted && sale ? `${sale.invoiceNo} saved. Print the invoice for the customer.` : undefined}
      onClose={onClose}
      size="xl"
      footer={
        <>
          <button className="btn btn-ghost" onClick={thermal} disabled={!sale || printing}>
            <Icon name="receipt" size={16} />
            {printing ? "Sending…" : "Receipt printer"}
          </button>
          {manage && sale && sale.status !== "CANCELLED" ? (
            <button className="btn btn-ghost" style={{ color: "var(--stop)" }} onClick={() => openDialog("cancel")}>
              Cancel sale
            </button>
          ) : null}
          <div className="grow" />
          {manage && sale?.status === "PENDING" ? (
            <button className="btn btn-dark" onClick={() => openDialog("settle")}>
              <Icon name="check" size={16} /> Payment received
            </button>
          ) : null}
          {justCompleted && onNewSale ? (
            <button className="btn" onClick={onNewSale}>
              Start next sale
            </button>
          ) : (
            <button className="btn" onClick={onClose}>
              Close
            </button>
          )}
          <button className="btn btn-primary" onClick={() => window.print()} disabled={!sale}>
            <Icon name="printer" size={16} />
            Print invoice
          </button>
        </>
      }
    >
      {error ? (
        <div className="modal-body">
          <ErrorBox>{error}</ErrorBox>
        </div>
      ) : !sale || !dealer ? (
        <Spinner />
      ) : (
        <div className="print-area">
          <div className="invoice">
            <div className="invoice-head">
              <div>
                <h1>{dealer.dealerName}</h1>
                <div className="muted">{dealer.address}</div>
                <div className="muted">
                  {[dealer.phone, dealer.email].filter(Boolean).join("  |  ")}
                </div>
                {dealer.businessRegNo ? <div className="muted">Business reg. no. {dealer.businessRegNo}</div> : null}
              </div>
              <div className="invoice-title">
                <h2>Sales invoice</h2>
                <div className="num" style={{ fontSize: 16, fontWeight: 700 }}>{sale.invoiceNo}</div>
                <div className="muted">{dateTime(sale.createdAt)}</div>
                <div style={{ marginTop: 6 }} className="no-print">
                  <SaleStatus status={sale.status} />
                </div>
              </div>
            </div>

            <div className="invoice-parties">
              <div>
                <h3>Customer</h3>
                <strong>{sale.customer.name}</strong>
                {sale.customer.nic ? <div>NIC {sale.customer.nic}</div> : null}
                <div>{sale.customer.phone}</div>
                {sale.customer.address ? <div>{sale.customer.address}</div> : null}
              </div>
              <div>
                <h3>Vehicle</h3>
                <strong>
                  {v.year} {v.make} {v.model} {v.variant || ""}
                </strong>
                <div>
                  Chassis {v.chassisNo}
                  {v.engineNo ? `, engine ${v.engineNo}` : ""}
                </div>
                <div>
                  {[v.regNo ? `Reg. ${v.regNo}` : "Unregistered", v.color, CONDITION_LABELS[v.condition]].filter(Boolean).join(", ")}
                </div>
                <div>
                  {[km(v.mileageKm), FUEL_LABELS[v.fuelType], TRANSMISSION_LABELS[v.transmission]].join(", ")}
                </div>
              </div>
            </div>

            <table className="invoice-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th className="right">Amount (LKR)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    {v.year} {v.make} {v.model} — stock no. {v.stockNo}
                  </td>
                  <td className="right num">{toNum(sale.vehiclePriceLKR).toLocaleString("en-LK", { minimumFractionDigits: 2 })}</td>
                </tr>
                {sale.items.map((i) => (
                  <tr key={i.id}>
                    <td>{i.description}</td>
                    <td className="right num">{toNum(i.amountLKR).toLocaleString("en-LK", { minimumFractionDigits: 2 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="invoice-sum">
              <div>
                <span>Vehicle + add-ons</span>
                <span className="num">{lkr(toNum(sale.vehiclePriceLKR) + toNum(sale.addOnsLKR), { cents: true })}</span>
              </div>
              {toNum(sale.discountLKR) > 0 ? (
                <div>
                  <span>Discount</span>
                  <span className="num">− {lkr(sale.discountLKR, { cents: true })}</span>
                </div>
              ) : null}
              {toNum(sale.tradeInLKR) > 0 ? (
                <div>
                  <span>Trade-in ({sale.tradeInDetails})</span>
                  <span className="num">− {lkr(sale.tradeInLKR, { cents: true })}</span>
                </div>
              ) : null}
              <div className="grand">
                <span>Total</span>
                <span className="num">{lkr(sale.totalLKR, { cents: true })}</span>
              </div>
              {p ? (
                <>
                  <div className="muted" style={{ marginTop: 8 }}>
                    <span>Payment</span>
                    <span>
                      {PAYMENT_LABELS[p.method]}
                      {p.reference ? ` (${p.reference})` : ""}
                    </span>
                  </div>
                  {p.method === "CASH" && p.receivedLKR != null ? (
                    <>
                      <div className="muted">
                        <span>Cash received</span>
                        <span className="num">{lkr(p.receivedLKR, { cents: true })}</span>
                      </div>
                      <div className="muted">
                        <span>Change</span>
                        <span className="num">{lkr(p.changeLKR, { cents: true })}</span>
                      </div>
                    </>
                  ) : null}
                  {p.method === "LEASING" ? (
                    <>
                      <div className="muted">
                        <span>Down payment</span>
                        <span className="num">{lkr(p.downPaymentLKR, { cents: true })}</span>
                      </div>
                      <div className="muted">
                        <span>Financed by {p.financeCompany}</span>
                        <span className="num">{lkr(p.financeAmountLKR, { cents: true })}</span>
                      </div>
                    </>
                  ) : null}
                  <div className="muted">
                    <span>Status</span>
                    <span>{p.status === "COMPLETED" ? "Paid" : p.status === "CANCELLED" ? "Cancelled" : "Awaiting payment"}</span>
                  </div>
                </>
              ) : null}
            </div>

            <div className="invoice-foot">
              <div>
                <div className="signature">Customer signature</div>
              </div>
              <div>
                <div className="signature">For {dealer.dealerName} — {sale.user?.name}</div>
              </div>
            </div>
            {dealer.invoiceFooter ? (
              <p className="muted" style={{ textAlign: "center", marginTop: 22 }}>
                {dealer.invoiceFooter}
              </p>
            ) : null}
          </div>
        </div>
      )}
      {dialog ? (
        <ConfirmDialog
          title={dialog === "settle" ? "Mark payment as received?" : `Cancel ${sale?.invoiceNo}?`}
          message={
            dialog === "settle"
              ? SETTLE_TEXT[sale?.payment?.method] || "Confirm the payment has been received."
              : "The sale is kept on record as cancelled and the vehicle goes back into stock as available. Refund the customer separately."
          }
          confirmLabel={dialog === "settle" ? "Mark as received" : "Cancel sale"}
          tone={dialog === "settle" ? "dark" : "danger"}
          busy={dialogBusy}
          error={dialogError}
          onConfirm={runDialog}
          onClose={() => setDialog(null)}
        >
          <label className="field">
            <span>{dialog === "settle" ? "Reference (bank ref., cheque no., facility no.)" : "Reason *"}</span>
            <input className="input" value={dialogInput} onChange={(e) => setDialogInput(e.target.value)} autoFocus />
          </label>
        </ConfirmDialog>
      ) : null}
    </Modal>
  );
}
