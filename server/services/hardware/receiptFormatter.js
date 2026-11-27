/**
 * Receipt formatter — turns a Sale (with vehicle, customer, items, payment,
 * user) into a simple structure the thermal printer adapters can render.
 */
const { toNumber, PAYMENT_METHOD_LABELS } = require("../constants");

/**
 * @typedef {Object} ReceiptShop
 * @property {string} name
 * @property {string=} address
 * @property {string=} phone
 * @property {string=} footer
 *
 * @typedef {Object} ReceiptLine
 * @property {string} name
 * @property {number} amount   negative for discount / trade-in
 *
 * @typedef {Object} Receipt
 * @property {ReceiptShop} shop
 * @property {string} receiptId
 * @property {Date} timestamp
 * @property {string} cashier
 * @property {string} customer
 * @property {ReceiptLine[]} items
 * @property {number} total
 * @property {Object|null} payment
 */

/**
 * @param {any} sale
 * @param {Record<string, string>} dealer  dealership profile (Setting table)
 * @returns {Receipt}
 */
function buildReceipt(sale, dealer) {
  const v = sale.vehicle || {};
  const items = [
    {
      name: `${v.year || ""} ${v.make || ""} ${v.model || ""} (${v.chassisNo || v.stockNo || ""})`.trim(),
      amount: toNumber(sale.vehiclePriceLKR),
    },
    ...(sale.items || []).map((/** @type {any} */ i) => ({ name: i.description, amount: toNumber(i.amountLKR) })),
  ];
  if (toNumber(sale.discountLKR) > 0) items.push({ name: "Discount", amount: -toNumber(sale.discountLKR) });
  if (toNumber(sale.tradeInLKR) > 0) items.push({ name: "Trade-in", amount: -toNumber(sale.tradeInLKR) });

  const p = sale.payment;
  return {
    shop: {
      name: dealer.dealerName,
      address: dealer.address,
      phone: dealer.phone,
      footer: dealer.invoiceFooter,
    },
    receiptId: sale.invoiceNo,
    timestamp: sale.createdAt ? new Date(sale.createdAt) : new Date(),
    cashier: sale.user?.name || "—",
    customer: sale.customer?.name || "—",
    items,
    total: toNumber(sale.totalLKR),
    payment: p
      ? {
          methodLabel: /** @type {Record<string,string>} */ (PAYMENT_METHOD_LABELS)[p.method] || p.method,
          status: p.status,
          amountPaid: p.receivedLKR != null ? toNumber(p.receivedLKR) : toNumber(p.amountLKR),
          change: p.changeLKR != null ? toNumber(p.changeLKR) : null,
        }
      : null,
  };
}

/** @param {Date} d */
function formatTimestamp(d) {
  return d.toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" });
}

/** @param {number} value */
function formatLkr(value) {
  return value.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

module.exports = { buildReceipt, formatTimestamp, formatLkr };
