'use client';
import { useEffect, useState } from 'react';

// Hastighetsmätning: slås på under Inställningar (bara för Mattias), eller med ?matning=1 (av med ?matning=0). Mäter alla hämtningar på sidan
// och visar de långsammaste i en liten ruta, så att man kan ta en skärmbild.
export default function Matning() {
  const [pa, setPa] = useState(false);
  const [lista, setLista] = useState([]);
  const [oppen, setOppen] = useState(true);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('matning');
    try { if (q === '1') localStorage.setItem('matning', '1'); if (q === '0') localStorage.removeItem('matning'); } catch {}
    let aktiv = false; try { aktiv = localStorage.getItem('matning') === '1'; } catch {}
    if (!aktiv || window.__matning) { setPa(aktiv); return; }
    window.__matning = [];
    const start = performance.now();
    const orig = window.fetch.bind(window);
    window.fetch = async (...a) => {
      const u = String(a[0]?.url || a[0]);
      const t0 = performance.now();
      try { return await orig(...a); }
      finally {
        // För databasen: tabell plus vilka filter frågan använder, så att man ser vilken sorts fråga det är
        let namn = u.replace(location.origin, '').replace(/\?.*$/, '');
        const m = u.match(/supabase\.co\/rest\/v1\/([^?]+)\??(.*)$/);
        if (m) { const f = [...new URLSearchParams(m[2]).entries()].filter(([k]) => !['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)).map(([k, v]) => k + '=' + v.split('.')[0]); namn = 'db: ' + m[1] + (f.length ? ' ' + [...new Set(f)].join(' ') : '') + ' [' + (a[1]?.method || 'GET') + ']'; }
        window.__matning.push({ namn, start: Math.round(t0 - start), ms: Math.round(performance.now() - t0) });
      }
    };
    setPa(true);
    const id = setInterval(() => setLista([...(window.__matning || [])]), 1000);
    return () => clearInterval(id);
  }, []);
  if (!pa) return null;
  const per = {};
  for (const x of lista) { const p = (per[x.namn] ||= { namn: x.namn, n: 0, ms: 0, max: 0, forst: x.start }); p.n++; p.ms += x.ms; p.max = Math.max(p.max, x.ms); }
  const topp = Object.values(per).sort((a, b) => b.max * Math.sqrt(b.n) - a.max * Math.sqrt(a.n)).slice(0, 16);
  const klar = lista.length ? Math.max(...lista.map((x) => x.start + x.ms)) : 0;
  return (
    <div style={{ position: 'fixed', left: 8, bottom: 80, zIndex: 9999, background: 'rgba(16,40,32,.95)', color: '#fff', borderRadius: 12, padding: '8px 10px', font: '12px/1.35 monospace', maxWidth: 'calc(100vw - 16px)' }}>
      <div onClick={() => setOppen(!oppen)} style={{ cursor: 'pointer', fontWeight: 700 }}>Mätning · {lista.length} hämtningar · allt klart efter {(klar / 1000).toFixed(1)} s {oppen ? '▾' : '▸'}</div>
      {oppen && topp.map((x) => <div key={x.namn}>{String(x.max).padStart(5)} ms {x.n > 1 ? `(${x.n}×)` : '    '} {x.namn.slice(0, 70)}</div>)}
    </div>
  );
}
