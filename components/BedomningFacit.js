'use client';
import { useEffect, useState } from 'react';
import { bedomningFacit } from '@/lib/bedomningLogg';
import { LAGEN } from '@/lib/bedomning';
import Link from 'next/link';

const pr = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–');

// Hur bra appens bedömning träffar: per läge på skalan, och hur skrällarmen har gått
export default function BedomningFacit() {
  const [f, setF] = useState(null);
  useEffect(() => { bedomningFacit().then(setF).catch(() => setF({ fel: true })); }, []);
  if (!f) return null;
  return (
    <section className="card pad bf">
      <div className="hk2-kh"><h3>Bedömningens facit</h3><span>{f.fel ? '' : `${f.antal} hästar med resultat`}</span></div>
      <Link href="/uppfoljning/analys" className="hk2-pill" style={{ marginBottom: 12, display: 'inline-flex' }}>Testa analysen bakåt på körda lopp ›</Link>
      {f.fel ? (
        <div className="muted" style={{ fontSize: 14 }}>Tabellen för bedömningar finns inte ännu. Kör supabase/bedomningar.sql i Supabase så börjar appen spara.</div>
      ) : f.antal === 0 ? (
        <div className="muted" style={{ fontSize: 14 }}>Appen sparar sin bedömning av varje häst före start när du öppnar Omgång. Facit visas här när de första loppen är körda.</div>
      ) : (
        <>
          <div className="bf-tab">
            <div className="h">Bedömning</div><div className="h r">Hästar</div><div className="h r">Vann</div><div className="h r">Topp 3</div>
            {f.nivaer.slice().reverse().map((n) => (
              <div key={n.niva} className="bf-rad">
                <div><span className="bf-skala">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= n.niva ? 'p' : ''} />)}</span>{LAGEN[n.niva]}</div>
                <div className="r">{n.antal}</div><div className="r">{pr(n.vinst, n.antal)}</div><div className="r">{pr(n.topp3, n.antal)}</div>
              </div>
            ))}
          </div>
          <div className="bf-skrall">
            <b>Skrällarm</b> (högst ett per lopp: en av loppets två bästa enligt bedömningen, spelad under 5 %): {f.skrall.antal ? <>{f.skrall.antal} hästar, {f.skrall.vinst} vann och {f.skrall.topp3} blev topp 3.{f.skrall.aterbetalning != null && <> 1 kr på vinnare på alla hade gett tillbaka {f.skrall.aterbetalning.toFixed(2).replace('.', ',')} kr i snitt.</>}</> : 'inga med resultat ännu.'}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Bedömningen bygger bara på travdata och odds, inte på dina rekar. Hästarna jämförs med varandra i loppet: högst en Favorit och två med Vinstchans per lopp. När fler lopp är sparade kan vikterna justeras efter vad som faktiskt träffar.</div>
        </>
      )}
    </section>
  );
}
