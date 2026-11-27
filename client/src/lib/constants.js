export const ROLE_LABELS = { SALES: "Sales executive", MANAGER: "Manager", ADMIN: "Administrator" };
export const ROLE_RANK = { SALES: 1, MANAGER: 2, ADMIN: 3 };

export const CONDITION_LABELS = { BRAND_NEW: "Brand new", RECONDITIONED: "Reconditioned", USED: "Used" };
export const FUEL_LABELS = { PETROL: "Petrol", DIESEL: "Diesel", HYBRID: "Hybrid", ELECTRIC: "Electric" };
export const TRANSMISSION_LABELS = { AUTO: "Automatic", MANUAL: "Manual" };
export const VEHICLE_STATUS_LABELS = { AVAILABLE: "Available", RESERVED: "Reserved", SOLD: "Sold" };
export const SALE_STATUS_LABELS = { COMPLETED: "Paid", PENDING: "Awaiting payment", CANCELLED: "Cancelled" };

export const PAYMENT_METHODS = [
  { value: "CASH", label: "Cash", icon: "cash", hint: "Paid in full now" },
  { value: "CARD", label: "Card", icon: "card", hint: "Paid in full now" },
  { value: "BANK_TRANSFER", label: "Bank transfer", icon: "bank", hint: "Confirm when it reaches the account" },
  { value: "CHEQUE", label: "Cheque", icon: "cheque", hint: "Confirm when the cheque clears" },
  { value: "LEASING", label: "Leasing", icon: "leasing", hint: "Down payment + finance company" },
];
export const PAYMENT_LABELS = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label]));

export const ADD_ON_PRESETS = [
  "Registration & number plates",
  "Comprehensive insurance (1 year)",
  "Accessories pack",
  "Extended warranty",
  "Full service pack",
];

export const LEASING_COMPANIES = [
  "LB Finance", "Commercial Leasing & Finance", "People's Leasing", "Central Finance",
  "LOLC Finance", "Vallibel Finance", "Singer Finance",
];

// Sales executives can discount up to this % without a manager (matches the server default).
export const SALES_MAX_DISCOUNT_PERCENT = 5;
