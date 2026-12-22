import { useRef, useState } from 'react';

// Smooth-ish area + line chart over time, with a hover crosshair and tooltip.
export function AreaChart({ data, height = 210, color = 'var(--brand)', format = (v) => v, formatLabel = (d) => d }) {
  const ref = useRef(null);
  const [active, setActive] = useState(null);
  const n = data.length;
  const H = 240, pad = 16;
  const max = Math.max(1, ...data.map((d) => d.value));
  const x = (i) => (n <= 1 ? 500 : (i / (n - 1)) * 1000);
  const y = (v) => pad + (1 - v / max) * (H - pad * 2);
  const pts = data.map((d, i) => [x(i), y(d.value)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L1000 ${H} L0 ${H} Z`;
  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setActive(Math.round(frac * (n - 1)));
  };
  const gid = `g-${color.replace(/[^a-z]/gi, '')}`;
  return (
    <div className="area-wrap" ref={ref} onPointerMove={onMove} onPointerLeave={() => setActive(null)}>
      <svg viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none" style={{ height }} aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2="1000" y1={pad + g * (H - pad * 2)} y2={pad + g * (H - pad * 2)} stroke="var(--line-2)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        <path d={area} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        {active !== null && <circle cx={pts[active][0]} cy={pts[active][1]} r="4.5" fill={color} stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
      </svg>
      {active !== null && (
        <>
          <div className="crosshair" style={{ left: `${(active / Math.max(1, n - 1)) * 100}%` }} />
          <div className="tip" style={{ left: `${(active / Math.max(1, n - 1)) * 100}%`, top: `${(pts[active][1] / H) * (height)}px` }}>
            {format(data[active].value)}<div className="tl">{formatLabel(data[active].label)}</div>
          </div>
        </>
      )}
    </div>
  );
}

// Horizontal bars. Single hue unless each row carries its own colour.
export function HBars({ rows, color = 'var(--brand)', format = (v) => v }) {
  if (!rows.length) return <p className="muted small">Nothing to show yet.</p>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div className="hbar" key={r.label} title={`${r.label}: ${format(r.n)}`}>
          <span className="lab">{r.color !== undefined && <i className="dot" style={{ background: r.color, display: 'inline-block', marginRight: 6 }} />}{r.label}</span>
          <div className="track"><div className="fill" style={{ width: `${(r.n / max) * 100}%`, background: r.color || color }} /></div>
          <span className="v tnum">{format(r.n)}</span>
        </div>
      ))}
    </div>
  );
}

// Donut for a composition (e.g. open / won / lost). Labelled, never colour-only.
export function Donut({ data, size = 150, centerLabel = 'Total' }) {
  const total = data.reduce((a, d) => a + d.n, 0);
  const r = 54, C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label={data.map((d) => `${d.label}: ${d.n}`).join(', ')}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--line-2)" strokeWidth="16" />
        {total > 0 && data.map((d) => {
          const frac = d.n / total;
          const el = (
            <circle key={d.label} cx="70" cy="70" r={r} fill="none" stroke={d.color} strokeWidth="16"
              strokeDasharray={`${frac * C} ${C}`} strokeDashoffset={-acc * C} transform="rotate(-90 70 70)"
              strokeLinecap={frac === 1 ? 'round' : 'butt'} />
          );
          acc += frac;
          return el;
        })}
        <text x="70" y="66" textAnchor="middle" className="donut-center" fill="var(--ink)" style={{ font: '800 24px var(--font)' }}>{total}</text>
        <text x="70" y="86" textAnchor="middle" fill="var(--faint)" style={{ font: '600 11px var(--font)' }}>{centerLabel}</text>
      </svg>
      <div className="legend" style={{ flexDirection: 'column', gap: 9 }}>
        {data.map((d) => (
          <div className="li" key={d.label}><i className="dot" style={{ background: d.color }} /><b className="tnum">{d.n}</b>&nbsp;{d.label}
            <span className="faint">&nbsp;· {total ? Math.round((d.n / total) * 100) : 0}%</span></div>
        ))}
      </div>
    </div>
  );
}

export function Sparkline({ data, color = 'var(--brand)' }) {
  const n = data.length;
  if (!n) return null;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => `${(i / Math.max(1, n - 1)) * 100},${30 - (v / max) * 26 - 2}`).join(' ');
  return (
    <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export function StatTile({ label, value, sub, icon, spark, color = 'var(--brand)' }) {
  return (
    <div className="tile">
      <div className="lab">{icon && <span className="ic">{icon}</span>}{label}</div>
      <div className="n tnum">{value}</div>
      {sub && <div className="sub">{sub}</div>}
      {spark && spark.some((v) => v > 0) && <Sparkline data={spark} color={color} />}
    </div>
  );
}
