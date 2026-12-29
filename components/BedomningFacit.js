'use client';
import { useEffect, useState } from 'react';
import { bedomningFacit } from '@/lib/bedomningLogg';
import { LAGEN } from '@/lib/bedomning';
import Link from 'next/link';

const pr = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–');
const dagText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' });
const kr = (x) => (x ?? 0).toFixed(2).replace('.', ',') + ' kr';

// Hur bra appens bedömning träffar: per läge på skalan, och hur skrällarmen har gått
export default function BedomningFacit() {
  const [f, setF] = useState(null);
  useEffect(() => { bedomningFacit().then(setF).catch(() => setF({ fel: true })); }, []);
  if (!f) return null;
  return (
    <section className="card pad bf">
      <div className="hk2-kh"><h3>Bedömningens facit</h3></div>
      {!f.fel && f.antal > 0 && (
        <p className="bf-omfang">
          Räknat på de <b>{f.lopp} lopp</b> du har öppnat i Rekbanken{f.fran && <> mellan <b>{dagText(f.fran)}</b> och <b>{dagText(f.till)}</b></>}, med {f.antal} hästar.
          Bedömningen sparas före start för varje lopp du tittar på under Omgång. Ett test på alla lopp i travdatabasen finns under <Link href="/uppfoljning/analys">Analysen</Link>.
        </p>
      )}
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
            <b>Statistisk vinnare</b>: {f.vinnare.antal ? <>{f.vinnare.antal} lopp, vann {pr(f.vinnare.vinst, f.vinnare.antal)}.{f.vinnare.aterbetalning != null && <> 1 kr på var och en gav tillbaka {kr(f.vinnare.aterbetalning)}.</>}</> : 'inga med resultat ännu.'}
            <br /><b>Värdespel</b> (modellens chans är minst 20 % större än oddset säger): {f.vardespel.antal ? <>{f.vardespel.antal} hästar, {f.vardespel.vinst} vann och {f.vardespel.topp3} blev topp 3. 1 kr på var och en gav tillbaka {kr(f.vardespel.aterbetalning)}.</> : 'inga med resultat ännu. De räknas från och med nu.'}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Bedömningen bygger bara på travdata och odds, inte på dina rekar. En modell tränad på tusentals körda lopp räknar fram varje hästs vinstchans. Högst en Favorit och två med Vinstchans per lopp.</div>
        </>
      )}
    </section>
  );
}
