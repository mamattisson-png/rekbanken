'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bevakade, starterFor } from '@/lib/bevakning';

const dag = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'numeric' });

// Ruta på Omgång: bevakade hästar som är anmälda till ett lopp de närmaste dagarna
export default function Bevakningar() {
  const [rader, setRader] = useState(null);
  const [antal, setAntal] = useState(0);
  const [oppen, setOppen] = useState(false);

  useEffect(() => {
    bevakade().then(async ({ lista, saknasTabell }) => {
      if (saknasTabell || !lista.length) return setRader([]);
      setAntal(lista.length);
      const st = await starterFor(lista.map((b) => b.hast_kort));
      setRader(lista.filter((b) => st[b.hast_kort]?.nasta).map((b) => ({ ...b, ...st[b.hast_kort] }))
        .sort((a, b) => a.nasta.datum.localeCompare(b.nasta.datum)));
    });
  }, []);

  if (!rader || !rader.length) return null;
  return (
    <>
    <button className={'bricka' + (oppen ? ' on' : '')} onClick={() => setOppen(!oppen)} aria-expanded={oppen}>
      <span style={{ color: oppen ? '#f1b37a' : '#e8833a' }}>★</span> {rader.length} {rader.length === 1 ? 'bevakad startar' : 'bevakade startar'} <span className="pil">{oppen ? '▲' : '▼'}</span>
    </button>
    {oppen && <section className="card pad" style={{ flexBasis: '100%', order: 10, borderLeft: '4px solid #e8833a' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 17 }}>★ Bevakade hästar som startar</div>
        <Link href="/bevakning" style={{ fontSize: 14 }}>Alla bevakade ({antal}) →</Link>
      </div>
      {rader.map((b) => (
        <div key={b.hast_kort} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid #ebe8df', fontSize: 14, flexWrap: 'wrap' }}>
          <span style={{ minWidth: 140 }}>
            <Link href={'/hast/' + encodeURIComponent(b.hast)} style={{ fontWeight: 700, textDecoration: 'none' }}>{b.hast}</Link>
            {b.notering && <span style={{ display: 'block', fontSize: 12.5, color: '#8a3b0a', fontStyle: 'italic' }}>”{b.notering}”</span>}
          </span>
          <span style={{ flex: '1 1 220px', minWidth: 0 }}>
            {b.nasta.struken ? <span style={{ color: '#8b1d1d', fontWeight: 600 }}>Struken · </span> : null}
            {dag(b.nasta.datum)} · {b.nasta.bana}{b.nasta.lopp_nr ? ` lopp ${b.nasta.lopp_nr}` : ''}{b.nasta.startnr ? ` · nr ${b.nasta.startnr}` : ''}{b.nasta.kusk ? ` · ${b.nasta.kusk}` : ''}
          </span>
          {b.senaste?.res && <span className="muted" style={{ fontSize: 13 }}>Senast: {b.senaste.res} ({b.senaste.bana})</span>}
        </div>
      ))}
    </section>}
    </>
  );
}
