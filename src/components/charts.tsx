import { useEffect, useRef, useState } from "react";

export const C1 = "#2563eb";
export const C2 = "#d97706";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const niceMax = (v: number) => {
  const p = Math.pow(10, Math.floor(Math.log10(v || 1)));
  return [1, 2, 4, 5, 8, 10].map((m) => m * p).find((x) => x >= v)!;
};

export interface Series { name: string; values: number[]; color: string; type: "bar" | "line" | "target" }

/** Single-axis time chart with hover tooltip, legend and a table view for screen readers. */
export function TimeChart({ labels, series, format = String, height = 240, label }: { labels: string[]; series: Series[]; format?: (n: number) => string; height?: number; label: string }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const L = 48, R = 12, T = 10, B = 26;
  const max = niceMax(Math.max(4, ...series.flatMap((s) => s.values)));
  const iw = Math.max(10, w - L - R), ih = height - T - B;
  const step = iw / labels.length;
  const x = (i: number) => L + step * i + step / 2;
  const y = (v: number) => T + ih - (v / max) * ih;
  const bw = Math.min(28, step * 0.55);
  const every = Math.ceil(labels.length / Math.max(1, Math.floor(iw / 34)));
  return (
    <div className="chart" ref={ref}>
      {series.length > 1 && (
        <div className="legend">{series.map((s) => <span key={s.name}><i className={`key key-${s.type}`} style={{ background: s.color }} />{s.name}</span>)}</div>
      )}
      <svg width={w} height={height} role="img" aria-label={label} onPointerLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={w - R} y1={y(max * f)} y2={y(max * f)} stroke={f === 0 ? "#cbd5e1" : "#eef2f7"} />
            <text x={L - 8} y={y(max * f) + 4} textAnchor="end">{format(Math.round(max * f * 100) / 100)}</text>
          </g>
        ))}
        {hover !== null && <rect x={L + step * hover} y={T} width={step} height={ih} fill="#2563eb" opacity={0.06} />}
        {series.map((s) =>
          s.type === "bar" ? s.values.map((v, i) => {
            const h = (v / max) * ih, r = Math.min(4, h);
            return <path key={i} fill={s.color} d={`M${x(i) - bw / 2} ${T + ih}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} />;
          }) : s.type === "target" ? s.values.map((v, i) => (
            <line key={i} x1={x(i) - bw / 2 - 3} x2={x(i) + bw / 2 + 3} y1={y(v)} y2={y(v)} stroke={s.color} strokeWidth={2} />
          )) : (
            <g key={s.name}>
              <path d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("")} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
              {s.values.map((v, i) => (i === hover || i === s.values.length - 1) && <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />)}
            </g>
          ),
        )}
        {labels.map((l, i) => (
          <g key={i}>
            {(labels.length - 1 - i) % every === 0 && <text x={x(i)} y={height - 8} textAnchor="middle">{l}</text>}
            <rect x={L + step * i} y={0} width={step} height={height} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
          </g>
        ))}
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: Math.min(Math.max(x(hover), 80), w - 80) }}>
          <b>{labels[hover]}</b>
          {series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}<em>{format(s.values[hover])}</em></span>)}
        </div>
      )}
      <table className="sr-only">
        <caption>{label}</caption>
        <thead><tr><th>Period</th>{series.map((s) => <th key={s.name}>{s.name}</th>)}</tr></thead>
        <tbody>{labels.map((l, i) => <tr key={i}><th>{l}</th>{series.map((s) => <td key={s.name}>{format(s.values[i])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function BarList({ rows }: { rows: { label: string; value: number; display: string; note?: string; onClick?: () => void }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="barlist">
      {rows.map((r) => (
        <li key={r.label}>
          <button type="button" onClick={r.onClick} disabled={!r.onClick}>
            <span className="barlist-top"><span>{r.label}{r.note && <small>{r.note}</small>}</span><strong>{r.display}</strong></span>
            <span className="track"><span style={{ width: `${(r.value / max) * 100}%` }} /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Tiny trend line for metric cards. The last point is emphasised. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(...values, 0), min = Math.min(...values, 0);
  const x = (i: number) => 3 + (i * 90) / Math.max(1, values.length - 1);
  const y = (v: number) => (max === min ? 26 : 25 - ((v - min) / (max - min)) * 21);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  return (
    <svg className="spark" viewBox="0 0 96 30" role="img" aria-label={label}>
      <path d={`${line}L${x(values.length - 1)} 29L${x(0)} 29Z`} fill={C1} opacity=".08" />
      <path d={line} fill="none" stroke={C1} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1] ?? 0)} r="2.5" fill={C1} />
    </svg>
  );
}
