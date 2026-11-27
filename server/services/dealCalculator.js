/**
 * Deal calculator — the single source of truth for how a vehicle sale is
 * priced and paid. Pure function (no database), so it is easy to unit test
 * and the client can never send its own totals: the server always recomputes.
 *
 *   subtotal = vehicle price + add-ons − discount
 *   total    = subtotal − trade-in value
 */
const {
  PAYMENT_METHODS,
  SALES_MAX_DISCOUNT_PERCENT,
  createHttpError,
  toNumber,
  money,
  cleanString,
} = require("./constants");

const MAX_ADD_ONS = 20;

/**
 * @param {unknown} value
 * @param {string} label
 */
function nonNegative(value, label) {
  if (value === undefined || value === null || value === "") return 0;
  const n = toNumber(value);
  if (!Number.isFinite(n) || n < 0) {
    throw createHttpError(`${label} must be zero or more`, 400);
  }
  return money(n);
}

/**
 * @typedef {Object} DealInput
 * @property {Array<{description: string, amountLKR: number|string}>} [addOns]
 * @property {number|string} [discountLKR]
 * @property {number|string} [tradeInLKR]
 * @property {string} [tradeInDetails]
 * @property {{ method: string, receivedLKR?: number|string, reference?: string,
 *              downPaymentLKR?: number|string, financeCompany?: string }} payment
 */

/**
 * @param {DealInput} input
 * @param {{ priceLKR: unknown }} vehicle
 * @param {string} role  Role of the logged-in user (SALES | MANAGER | ADMIN)
 */
function calculateDeal(input, vehicle, role) {
  const vehiclePrice = money(toNumber(vehicle.priceLKR));
  if (vehiclePrice <= 0) {
    throw createHttpError("This vehicle has no selling price set", 400);
  }

  // ---- Add-ons ------------------------------------------------------------
  const rawAddOns = Array.isArray(input.addOns) ? input.addOns : [];
  if (rawAddOns.length > MAX_ADD_ONS) {
    throw createHttpError(`A sale can have at most ${MAX_ADD_ONS} add-ons`, 400);
  }
  const addOns = rawAddOns.map((item, i) => {
    const description = cleanString(item?.description);
    if (!description) {
      throw createHttpError(`Add-on ${i + 1} needs a description`, 400);
    }
    const amount = toNumber(item?.amountLKR);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw createHttpError(`Add-on "${description}" needs an amount above 0`, 400);
    }
    return { description, amountLKR: money(amount) };
  });
  const addOnsTotal = money(addOns.reduce((s, a) => s + a.amountLKR, 0));

  // ---- Discount -----------------------------------------------------------
  const discount = nonNegative(input.discountLKR, "Discount");
  if (discount > vehiclePrice) {
    throw createHttpError("Discount cannot be more than the vehicle price", 400);
  }
  if (role === "SALES") {
    const limit = money((vehiclePrice * SALES_MAX_DISCOUNT_PERCENT) / 100);
    if (discount > limit) {
      throw createHttpError(
        `Sales executives can discount up to ${SALES_MAX_DISCOUNT_PERCENT}% (LKR ${limit.toLocaleString("en-LK")}). Ask a manager for a bigger discount.`,
        403,
      );
    }
  }

  const subtotal = money(vehiclePrice + addOnsTotal - discount);

  // ---- Trade-in -----------------------------------------------------------
  const tradeIn = nonNegative(input.tradeInLKR, "Trade-in value");
  const tradeInDetails = cleanString(input.tradeInDetails);
  if (tradeIn > 0 && !tradeInDetails) {
    throw createHttpError(
      "Describe the trade-in vehicle (e.g. make, model, reg. no.)",
      400,
    );
  }
  if (tradeIn > subtotal) {
    throw createHttpError("Trade-in value cannot be more than the deal amount", 400);
  }

  const total = money(subtotal - tradeIn);

  // ---- Payment ------------------------------------------------------------
  const paymentInput = input.payment || /** @type {any} */ ({});
  const method = String(paymentInput.method || "").trim().toUpperCase();
  if (!PAYMENT_METHODS.includes(method)) {
    throw createHttpError("Choose a payment method", 400);
  }
  const reference = cleanString(paymentInput.reference);

  /** @type {{ method: string, status: string, amountLKR: number, receivedLKR: number|null, changeLKR: number|null, downPaymentLKR: number|null, financeAmountLKR: number|null, financeCompany: string|null, reference: string|null }} */
  const payment = {
    method,
    status: "PENDING",
    amountLKR: total,
    receivedLKR: null,
    changeLKR: null,
    downPaymentLKR: null,
    financeAmountLKR: null,
    financeCompany: null,
    reference,
  };

  if (total === 0) {
    // Trade-in covers the whole deal: nothing left to collect.
    payment.status = "COMPLETED";
  } else {
    switch (method) {
      case "CASH": {
        const received = nonNegative(paymentInput.receivedLKR, "Cash received");
        if (received < total) {
          throw createHttpError(
            `Cash received is LKR ${money(total - received).toLocaleString("en-LK")} short of the total`,
            400,
          );
        }
        payment.receivedLKR = received;
        payment.changeLKR = money(received - total);
        payment.status = "COMPLETED";
        break;
      }
      case "CARD":
        payment.status = "COMPLETED";
        break;
      case "BANK_TRANSFER":
        // Confirmed by a manager once the money shows in the bank account.
        payment.status = "PENDING";
        break;
      case "CHEQUE":
        if (!reference) {
          throw createHttpError("Enter the cheque number", 400);
        }
        payment.status = "PENDING"; // until the cheque clears
        break;
      case "LEASING": {
        const company = cleanString(paymentInput.financeCompany);
        if (!company) {
          throw createHttpError("Enter the leasing / finance company", 400);
        }
        const down = nonNegative(paymentInput.downPaymentLKR, "Down payment");
        if (down >= total) {
          throw createHttpError(
            "Down payment must be less than the total — otherwise choose another payment method",
            400,
          );
        }
        payment.financeCompany = company;
        payment.downPaymentLKR = down;
        payment.financeAmountLKR = money(total - down);
        payment.status = "PENDING"; // until the finance company releases funds
        break;
      }
      default:
        throw createHttpError("Choose a payment method", 400);
    }
  }

  return {
    vehiclePriceLKR: vehiclePrice,
    addOns,
    addOnsLKR: addOnsTotal,
    discountLKR: discount,
    subtotalLKR: subtotal,
    tradeInLKR: tradeIn,
    tradeInDetails: tradeIn > 0 ? tradeInDetails : null,
    totalLKR: total,
    payment,
    saleStatus: payment.status === "COMPLETED" ? "COMPLETED" : "PENDING",
  };
}

module.exports = { calculateDeal, MAX_ADD_ONS };
