'use client';
import { useEffect, useState } from 'react';

// Nedräkning till spelstopp. Orange under 15 minuter, röd de sista 5. Visas inte när spelet har stängt.
const klock = (d) => d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });

export function nedrakningText(start, nu = Date.now()) {
  const t = new Date(start).getTime();
  if (!start || !Number.isFinite(t)) return null;
  const kvar = t - nu;
  if (kvar <= 0) return null;
  const min = Math.floor(kvar / 60000);
  if (min >= 12 * 60) {
    const d = new Date(t);
    const dag = d.toLocaleDateString('sv-SE', { weekday: 'short' });
    return { text: `Spelstopp ${dag} ${klock(d)}`, niva: 'lugn' };
  }
  const tim = Math.floor(min / 60), m = min % 60;
  const tid = min < 1 ? 'under 1 min' : tim ? `${tim} tim ${m} min` : `${m} min`;
  return { text: `Spelstopp om ${tid}`, niva: min < 5 ? 'rod' : min < 15 ? 'orange' : 'lugn' };
}

const FARG = {
  ljus: { lugn: ['#e8efe9', '#16352a'], orange: ['#fde7d3', '#8a3b0a'], rod: ['#f6d5d5', '#8b1d1d'] },
  mork: { lugn: ['rgba(255,255,255,.10)', '#f4f2ec'], orange: ['#e8833a', '#16352a'], rod: ['#c0392b', '#fff'] }
};

export default function Nedrakning({ start, mork = false, style }) {
  const [nu, setNu] = useState(() => Date.now());
  useEffect(() => {
    if (!start) return;
    const t = setInterval(() => setNu(Date.now()), 15000);
    return () => clearInterval(t);
  }, [start]);
  const n = nedrakningText(start, nu);
  if (!n) return null;
  const [bg, fg] = FARG[mork ? 'mork' : 'ljus'][n.niva];
  return (
    <span title={'Spelstopp ' + klock(new Date(start))}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999, background: bg, color: fg, fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', ...style }}>
      ⏱ {n.text}
    </span>
  );
}
