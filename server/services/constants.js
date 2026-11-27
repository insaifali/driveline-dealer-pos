/**
 * Shared constants + small helpers used by routes and services.
 * SQLite has no enums, so every "enum" column is validated against these lists.
 */

const ROLES = Object.freeze(["SALES", "MANAGER", "ADMIN"]);
const VEHICLE_STATUSES = Object.freeze(["AVAILABLE", "RESERVED", "SOLD"]);
const CONDITIONS = Object.freeze(["BRAND_NEW", "RECONDITIONED", "USED"]);
const FUEL_TYPES = Object.freeze(["PETROL", "DIESEL", "HYBRID", "ELECTRIC"]);
const TRANSMISSIONS = Object.freeze(["AUTO", "MANUAL"]);
const SALE_STATUSES = Object.freeze(["COMPLETED", "PENDING", "CANCELLED"]);
const PAYMENT_METHODS = Object.freeze([
  "CASH",
  "CARD",
  "BANK_TRANSFER",
  "CHEQUE",
  "LEASING",
]);

const PAYMENT_METHOD_LABELS = Object.freeze({
  CASH: "Cash",
  CARD: "Card",
  BANK_TRANSFER: "Bank transfer",
  CHEQUE: "Cheque",
  LEASING: "Leasing / finance",
});

// Sales executives may give up to this % discount on the vehicle price
// without a manager. Managers and admins have no limit.
const SALES_MAX_DISCOUNT_PERCENT = Number(
  process.env.SALES_MAX_DISCOUNT_PERCENT ?? 5,
);

// A vehicle in stock longer than this is flagged as "aging" on the dashboard.
const AGING_STOCK_DAYS = Number(process.env.AGING_STOCK_DAYS ?? 60);

/**
 * @param {string} message
 * @param {number} statusCode
 */
function createHttpError(message, statusCode) {
  const error = /** @type {Error & { statusCode?: number }} */ (
    new Error(message)
  );
  error.statusCode = statusCode;
  return error;
}

/**
 * Prisma Decimal / string / number → number.
 * @param {unknown} value
 * @returns {number}
 */
function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const n = parseFloat(value);
    return Number.isNaN(n) ? 0 : n;
  }
  if (typeof value === "object" && value && "toNumber" in value) {
    // @ts-ignore - Decimal.js exposes toNumber.
    return value.toNumber();
  }
  const n = Number(value);
  return Number.isNaN(n) ? 0 : n;
}

/** Round to 2 decimal places (money). @param {number} n */
function money(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Trim a string; return null for empty / non-string values.
 * @param {unknown} value
 * @returns {string | null}
 */
function cleanString(value) {
  if (typeof value !== "string") {
    if (typeof value === "number") return String(value);
    return null;
  }
  const t = value.trim();
  return t === "" ? null : t;
}

/**
 * Read a single string from an Express query value.
 * @param {unknown} value
 * @returns {string | undefined}
 */
function getQueryString(value) {
  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0] : undefined;
  }
  return typeof value === "string" ? value : undefined;
}

/**
 * @param {unknown} value
 * @param {number} fallback
 */
function getQueryInt(value, fallback) {
  const raw = getQueryString(value);
  const parsed = raw ? parseInt(raw, 10) : fallback;
  return Number.isNaN(parsed) ? fallback : parsed;
}

/** @param {Date} date */
function startOfDay(date) {
  const v = new Date(date);
  v.setHours(0, 0, 0, 0);
  return v;
}

/** @param {Date} date */
function endOfDay(date) {
  const v = new Date(date);
  v.setHours(23, 59, 59, 999);
  return v;
}

/**
 * Local-time YYYY-MM-DD key (never toISOString — that shifts the day for
 * timezones east of UTC such as Sri Lanka, UTC+5:30).
 * @param {Date} date
 */
function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

module.exports = {
  ROLES,
  VEHICLE_STATUSES,
  CONDITIONS,
  FUEL_TYPES,
  TRANSMISSIONS,
  SALE_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  SALES_MAX_DISCOUNT_PERCENT,
  AGING_STOCK_DAYS,
  createHttpError,
  toNumber,
  money,
  cleanString,
  getQueryString,
  getQueryInt,
  startOfDay,
  endOfDay,
  toDateKey,
};
