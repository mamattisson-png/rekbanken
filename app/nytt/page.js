'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { NYHETER, senastSett, markeraSett, tidFor } from '@/lib/nyheter';

const dagText = (t) => {
  const d = new Date(t + '+01:00'), idag = new Date().toLocaleDateString('sv-SE'), dag = d.toLocaleDateString('sv-SE');
  if (dag === idag) return 'Idag';
  if (dag === new Date(Date.now() - 864e5).toLocaleDateString('sv-SE')) return 'Igår';
  return d.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
};

// Vad är nytt: ändringar i Rekbanken, nyast först. Det som är nytt sedan senaste besöket är markerat.
export default function Nytt() {
  const [sett, setSett] = useState(null);
  useEffect(() => { setSett(senastSett()); markeraSett(); }, []);
  const dagar = [];
  for (const n of NYHETER) {
    const d = dagText(n.tid);
    if (!dagar.length || dagar[dagar.length - 1].d !== d) dagar.push({ d, rader: [] });
    dagar[dagar.length - 1].rader.push(n);
  }
  const antalNya = sett ? NYHETER.filter((n) => tidFor(n.tid) > sett).length : 0;
  return (
    <main style={{ maxWidth: 720 }}>
      <h1>Vad är nytt?</h1>
      <p className="muted" style={{ margin: '6px 0 14px' }}>
        {antalNya ? `${antalNya === 1 ? '1 ändring' : antalNya + ' ändringar'} sedan du var inne senast är markerade.` : 'Inget nytt sedan du var inne senast. Här är det som ändrats den senaste tiden.'}
      </p>
      {dagar.map((g) => (
        <section key={g.d} className="nytt-dag">
          <h2>{g.d}</h2>
          <div className="card">
            {g.rader.map((n, i) => (
              <div key={i} className={'nytt-post' + (sett && tidFor(n.tid) > sett ? ' ny' : '')}>
                <div className="nytt-titel">{sett && tidFor(n.tid) > sett && <span className="nytt-ny">Ny</span>}{n.titel}</div>
                <div className="nytt-text">{n.text}{n.lank && <> <Link href={n.lank}>Visa ›</Link></>}</div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
