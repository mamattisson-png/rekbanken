'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bevakade, starterFor, slutaBevaka } from '@/lib/bevakning';
import { fmtDate } from '@/lib/rek';

const dag = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Bevakning() {
  const [lista, setLista] = useState(null);
  const [fel, setFel] = useState('');

  async function ladda() {
    const { lista: l, saknasTabell } = await bevakade();
    if (saknasTabell) { setFel('Tabellen för bevakning finns inte än – kör SQL-filen supabase/bevakning.sql i Supabase (SQL Editor).'); return setLista([]); }
    const st = await starterFor(l.map((b) => b.hast_kort));
    const rader = l.map((b) => ({ ...b, ...st[b.hast_kort] }));
    rader.sort((a, b) => (a.nasta ? 0 : 1) - (b.nasta ? 0 : 1) || (a.nasta?.datum || '').localeCompare(b.nasta?.datum || '') || a.hast.localeCompare(b.hast, 'sv'));
    setLista(rader);
  }
  useEffect(() => { ladda(); }, []);

  async function tabort(k) {
    setLista((x) => x.filter((r) => r.hast_kort !== k));
    await slutaBevaka(k);
  }

  return (
    <main><Tillbaka />
      <div className="eyebrow">Bevakning</div>
      <h1>Hästar du följer</h1>
      <p className="muted" style={{ maxWidth: 640 }}>
        Tryck ☆ Bevaka på ett hästkort för att lägga till en häst. När den anmäls till ett lopp syns det här och överst på Omgång.
        Startlistorna hämtas för de närmaste sju dagarna.
      </p>
      {fel && <div className="msg err" style={{ marginTop: 16 }}>{fel}</div>}
      {lista === null && <div className="muted" style={{ marginTop: 20 }}>Hämtar…</div>}
      {lista && !lista.length && !fel && <div className="card pad" style={{ marginTop: 20 }}>Inga bevakade hästar än. Öppna ett hästkort och tryck ☆ Bevaka.</div>}
      {lista && lista.length > 0 && (
        <section className="card" style={{ marginTop: 20, overflow: 'hidden' }}>
          {lista.map((b) => (
            <div key={b.hast_kort} className="row" style={{ alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ color: '#e8833a', fontSize: 18 }}>★</span>
              <div style={{ minWidth: 170 }}>
                <Link href={'/hast/' + encodeURIComponent(b.hast)} style={{ fontWeight: 700, textDecoration: 'none' }}>{b.hast}</Link>
                {b.notering && <div style={{ fontSize: 13, color: '#8a3b0a', fontStyle: 'italic' }}>”{b.notering}”</div>}
              </div>
              <div style={{ flex: 1, minWidth: 220, fontSize: 14 }}>
                {b.nasta ? (
                  <span style={{ color: b.nasta.struken ? '#8b1d1d' : '#16352a', fontWeight: 600 }}>
                    {b.nasta.struken ? 'Struken: ' : 'Startar '}{dag(b.nasta.datum)} · {b.nasta.bana}{b.nasta.lopp_nr ? ` lopp ${b.nasta.lopp_nr}` : ''}{b.nasta.startnr ? ` · nr ${b.nasta.startnr}` : ''}{b.nasta.kusk ? ` · ${b.nasta.kusk}` : ''}
                  </span>
                ) : <span className="muted">Ingen start anmäld</span>}
                {b.senaste && <div className="muted" style={{ fontSize: 13 }}>Senast: {b.senaste.res || '–'} · {b.senaste.bana} {fmtDate(b.senaste.datum)}</div>}
              </div>
              <span className="muted" style={{ fontSize: 12 }}>Sedan {fmtDate(String(b.skapad).slice(0, 10))}</span>
              <button className="btn alt" style={{ minHeight: 34, padding: '0 12px', fontSize: 13 }} onClick={() => tabort(b.hast_kort)}>Ta bort</button>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
