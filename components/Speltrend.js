'use client';
// Litet diagram över hur hästens V-procent har rört sig under dagen (ögonblicksbilder från trav_odds + nuläget).
const klock = (t) => new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
const pr = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',') + ' %';

export default function Speltrend({ lista, procentNu, typ }) {
  const pts = (lista || []).filter((x) => x.procent != null).map((x) => ({ t: new Date(x.tid).getTime(), v: Number(x.procent) }));
  if (procentNu != null) pts.push({ t: Date.now(), v: Number(procentNu) });
  if (pts.length < 3) return null;
  const W = 300, H = 64, P = 6;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
  const vs = pts.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs), sp = Math.max(hi - lo, 2);
  const x = (t) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (v) => H - P - ((v - (lo - (sp - (hi - lo)) / 2)) / sp) * (H - 2 * P);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const forsta = pts[0].v, sista = pts[pts.length - 1].v, upp = sista - forsta >= 0;
  const farg = Math.abs(sista - forsta) < 1 ? '#6b7871' : upp ? '#1f6b45' : '#b3413a';
  return (
    <div className="speltrend">
      <div className="st-topp"><b>{typ || 'V'}-procent under dagen</b><span style={{ color: farg }}>{pr(forsta)} → {pr(sista)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label={`Spelprocenten har gått från ${pr(forsta)} till ${pr(sista)}`}>
        <path d={`${d} L${x(t1)},${H} L${x(t0)},${H} Z`} fill={farg} opacity=".1" />
        <path d={d} fill="none" stroke={farg} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <circle cx={x(pts[pts.length - 1].t)} cy={y(sista)} r="3.5" fill={farg} />
      </svg>
      <div className="st-tid"><span>{klock(t0)}</span><span>nu</span></div>
    </div>
  );
}
