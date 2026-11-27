/**
 * Minimal SVG bar chart (no chart library needed).
 * data: [{ label, value }]  format: value → label string for the top of bars
 */
export default function BarChart({ data, format = (v) => String(v), height = 190, color = "var(--ink)", highlightLast = true }) {
  const width = 560;
  const padTop = 22;
  const padBottom = 24;
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = width / Math.max(1, data.length);
  const barW = Math.min(46, slot * 0.56);
  const innerH = height - padTop - padBottom;

  return (
    <svg className="bars" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Bar chart">
      <line x1="0" x2={width} y1={height - padBottom} y2={height - padBottom} stroke="var(--line)" />
      {data.map((d, i) => {
        const h = d.value > 0 ? Math.max(3, (d.value / max) * innerH) : 0;
        const x = i * slot + (slot - barW) / 2;
        const y = height - padBottom - h;
        const isLast = highlightLast && i === data.length - 1;
        return (
          <g key={d.label + i}>
            <rect x={x} y={y} width={barW} height={h} rx="4" fill={isLast ? "var(--plate)" : color} stroke={isLast ? "var(--plate-ink)" : "none"} strokeWidth={isLast ? 1.2 : 0} />
            {d.value > 0 ? (
              <text x={x + barW / 2} y={y - 6} textAnchor="middle" style={{ fill: "var(--text)" }}>
                {format(d.value)}
              </text>
            ) : null}
            <text x={x + barW / 2} y={height - 7} textAnchor="middle">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
