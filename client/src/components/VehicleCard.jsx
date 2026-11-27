import Icon from "./Icon";
import { Plate } from "./ui";
import { CONDITION_LABELS, FUEL_LABELS, TRANSMISSION_LABELS } from "../lib/constants";
import { km, toNum } from "../lib/format";

/** A vehicle shown like a showroom window sticker. */
export default function VehicleCard({ vehicle: v, selected, onSelect }) {
  const isNew = v.condition === "BRAND_NEW";
  return (
    <button
      type="button"
      className={`vcard ${selected ? "selected" : ""}`}
      onClick={() => onSelect(v)}
      aria-pressed={selected}
    >
      {selected ? (
        <span className="vcard-check" aria-hidden="true">
          <Icon name="check" size={14} strokeWidth={2.6} />
        </span>
      ) : null}
      <div className="vcard-top">
        <Plate white={!!v.regNo}>{v.regNo || v.stockNo}</Plate>
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {v.status === "RESERVED" ? <span className="badge badge-hold">Reserved</span> : null}
          <span className={`chip ${isNew ? "chip-new" : ""}`}>{CONDITION_LABELS[v.condition]}</span>
        </div>
      </div>
      <div>
        <div className="vcard-title">
          <span className="yr">{v.year}</span>
          {v.make} {v.model}
        </div>
        <div className="vcard-variant">{[v.variant, v.category?.name, v.regNo ? v.stockNo : null].filter(Boolean).join(", ")}</div>
      </div>
      <div className="specs">
        <span><Icon name="gauge" size={15} />{km(v.mileageKm)}</span>
        <span><Icon name="fuel" size={15} />{FUEL_LABELS[v.fuelType]}</span>
        <span><Icon name="gearbox" size={15} />{TRANSMISSION_LABELS[v.transmission]}</span>
        <span><Icon name="palette" size={15} />{v.color || "—"}</span>
      </div>
      <div className="vcard-price">
        <span className="price">
          <small>LKR</small>
          {toNum(v.priceLKR).toLocaleString("en-LK")}
        </span>
      </div>
    </button>
  );
}
