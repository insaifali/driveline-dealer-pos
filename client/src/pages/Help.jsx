import { Link } from "react-router-dom";
import { Plate } from "../components/ui";
import { SALES_MAX_DISCOUNT_PERCENT } from "../lib/constants";

export default function Help() {
  return (
    <div className="page" style={{ maxWidth: 980 }}>
      <div className="page-head">
        <div>
          <h1>Help</h1>
          <p>How to sell a vehicle and keep the showroom up to date.</p>
        </div>
      </div>

      <div className="dash-grid">
        <section className="panel col-7">
          <div className="panel-head"><h2>Selling a vehicle</h2></div>
          <div className="panel-body">
            <ol className="help-steps">
              <li><div>Open <Link to="/sale">New sale</Link> and click the vehicle the customer is buying. Use the search box or the type tabs to find it fast.</div></li>
              <li><div>Search for the customer by name, phone or NIC. If they're new, choose <strong>Add new customer</strong> and type their details — they're saved with the sale.</div></li>
              <li><div>Add any extras (registration, insurance, accessories), a discount, and the value of a trade-in vehicle if there is one.</div></li>
              <li><div>Choose how they're paying. For cash, enter the amount received to see the change. For leasing, enter the finance company and down payment.</div></li>
              <li><div>Click <strong>Complete sale</strong>, then print the invoice for the customer to sign.</div></li>
            </ol>
          </div>
        </section>

        <section className="panel col-5">
          <div className="panel-head"><h2>Good to know</h2></div>
          <div className="panel-body prose">
            <p>
              <strong>Stock tags.</strong> Every vehicle gets a stock number like <Plate>STK-0012</Plate>. Registered vehicles also show their
              number plate in white.
            </p>
            <p>
              <strong>Reserving.</strong> Open a vehicle on the Vehicle stock page and click Reserve when a customer pays an advance. It
              stays visible in New sale with a reserved label.
            </p>
            <p>
              <strong>Discounts.</strong> Sales executives can give up to {SALES_MAX_DISCOUNT_PERCENT}% off the vehicle price. Bigger
              discounts need a manager to complete the sale.
            </p>
            <p>
              <strong>Pending payments.</strong> Bank transfers, cheques and leasing stay as "Awaiting payment" until a manager opens
              the sale and clicks Payment received.
            </p>
            <p>
              <strong>Cancelling.</strong> Managers can cancel a sale from Sales &amp; invoices. The vehicle goes back into stock and the
              cancelled invoice stays on record.
            </p>
            <p>
              <strong>Offline.</strong> Everything is saved on this computer, so you can keep selling without internet.
            </p>
          </div>
        </section>

        <section className="panel col-12">
          <div className="panel-head"><h2>Who can do what</h2></div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Task</th><th>Sales executive</th><th>Manager</th><th>Administrator</th></tr>
              </thead>
              <tbody>
                {[
                  ["Sell vehicles, print invoices", "Yes", "Yes", "Yes"],
                  ["Add and edit customers", "Yes", "Yes", "Yes"],
                  ["Reserve / release vehicles", "Yes", "Yes", "Yes"],
                  ["Add vehicles, change prices, see cost and margin", "—", "Yes", "Yes"],
                  ["Dashboard, confirm payments, cancel sales", "—", "Yes", "Yes"],
                  ["Users and dealership details", "—", "—", "Yes"],
                ].map((r) => (
                  <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
