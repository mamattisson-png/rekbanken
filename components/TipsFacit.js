'use client';
import { useEffect, useState } from 'react';
import { tipsFacit } from '@/lib/tipsFacit';
import { bedomningFacit } from '@/lib/bedomningLogg';

const pr = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–');
const kr = (x) => (x ?? 0).toFixed(2).replace('.', ',') + ' kr';
const ROLL = { spik: 'Spikar', skrall: 'Skrällar', drag: 'Drag' };

// Hur ofta tipsarna har rätt, med analysen som jämförelse
export default function TipsFacit() {
  const [f, setF] = useState(null);
  const [a, setA] = useState(null);
  useEffect(() => {
    tipsFacit().then(setF).catch(() => setF({ fel: true }));
    bedomningFacit().then(setA).catch(() => {});
  }, []);
  if (!f) return null;
  const roller = ['spik', 'skrall', 'drag'].filter((r) => f.rader?.some((x) => x.roll === r));
  return (
    <section className="card pad bf" style={{ marginTop: 16 }}>
      <div className="hk2-kh"><h3>Tipsarnas facit</h3><span>{f.fel ? '' : `${f.antal || 0} tippade hästar med resultat`}</span></div>
      {f.fel ? (
        <div className="muted" style={{ fontSize: 14 }}>Tabellen tips_hastar finns inte ännu. Kör supabase/tips_hastar.sql i Supabase.</div>
      ) : !f.rader.length ? (
        <div className="muted" style={{ fontSize: 14 }}>Appen läser tipsen och noterar vilka hästar som tippas som spik, skräll eller drag. Facit visas här när de första loppen är körda och resultaten finns i travdatabasen.</div>
      ) : (
        <>
          {roller.map((r) => (
            <div key={r} style={{ marginTop: 10 }}>
              <div className="tf-roll">{ROLL[r]}</div>
              <div className="at-tab tf">
                <div className="h">Källa</div><div className="h r">Antal</div><div className="h r">Vann</div><div className="h r">Topp 3</div><div className="h r">1 kr gav</div>
                {f.rader.filter((x) => x.roll === r).map((x) => (
                  <div key={x.kalla} className="at-rad"><div>{x.kalla}</div><div className="r">{x.antal}</div><div className="r">{pr(x.vann, x.antal)}</div><div className="r">{pr(x.topp3, x.antal)}</div><div className="r">{kr(x.aterbetalning)}</div></div>
                ))}
                {r === 'spik' && a?.vinnare?.antal > 0 && (
                  <div className="at-rad ny"><div>Analysen: statistisk vinnare</div><div className="r">{a.vinnare.antal}</div><div className="r">{pr(a.vinnare.vinst, a.vinnare.antal)}</div><div className="r">{pr(a.vinnare.topp3, a.vinnare.antal)}</div><div className="r">{kr(a.vinnare.aterbetalning)}</div></div>
                )}
                {r === 'skrall' && a?.vardespel?.antal > 0 && (
                  <div className="at-rad ny"><div>Analysen: värdespel</div><div className="r">{a.vardespel.antal}</div><div className="r">{pr(a.vardespel.vinst, a.vardespel.antal)}</div><div className="r">{pr(a.vardespel.topp3, a.vardespel.antal)}</div><div className="r">{kr(a.vardespel.aterbetalning)}</div></div>
                )}
              </div>
            </div>
          ))}
          <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>Rollen läses ut från orden runt hästnamnet i tipset (spik, skräll, drag) och kan ibland bli fel. 1 kr gav räknas på slutoddset. Få spel säger lite: vänta tills det finns minst ett hundratal per rad.</div>
        </>
      )}
    </section>
  );
}
