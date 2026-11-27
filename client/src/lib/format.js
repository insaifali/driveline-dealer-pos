/** Formatting helpers. LKR is always formatted with the en-LK locale. */

export function toNum(value) {
  if (value === null || value === undefined || value === "") return 0;
  const n = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

/** "LKR 7,950,000" — whole rupees unless cents exist. */
export function lkr(value, { cents = false } = {}) {
  const n = toNum(value);
  const hasCents = cents || Math.round(n * 100) % 100 !== 0;
  return `LKR ${n.toLocaleString("en-LK", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/** Short form for charts and tiles: 7.95M, 850K */
export function lkrShort(value) {
  const n = toNum(value);
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 1 : 2).replace(/\.?0+$/, "")}M`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.round(n));
}

export function km(value) {
  const n = toNum(value);
  return n === 0 ? "0 km" : `${n.toLocaleString("en-LK")} km`;
}

export function date(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-LK", { day: "numeric", month: "short", year: "numeric" });
}

export function dateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-LK", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function vehicleTitle(v) {
  if (!v) return "";
  return `${v.year} ${v.make} ${v.model}`;
}

/** Local YYYY-MM-DD for <input type="date"> */
export function inputDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
