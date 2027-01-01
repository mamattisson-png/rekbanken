'use client';
import { useEffect, useState } from 'react';
import { tipsFacit } from '@/lib/tipsFacit';
import { hamtaArkiv } from '@/lib/tipsLogg';
import { bedomningFacit } from '@/lib/bedomningLogg';

const pr = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–');
const kr = (x) => (x ?? 0).toFixed(2).replace('.', ',') + ' kr';

// En ruta: andel som vann stort, antal och vad 1 kr gav under
function Ruta({ g }) {
  if (!g?.antal) return <div className="tf-c tom">–</div>;
  return (
    <div className="tf-c">
      <b>{pr(g.vann, g.antal)}</b>
      <span>{g.antal} st · {kr(g.aterbetalning)}</span>
    </div>
  );
}

// Hur ofta tipsarna har rätt: en rad per tipsare, med analysen överst som jämförelse
export default function TipsFacit() {
  const [f, setF] = useState(null);
  const [a, setA] = useState(null);
  const [alla, setAlla] = useState(false);
  const [arkiv, setArkiv] = useState('');
  const [kor, setKor] = useState(false);
  async function hamtaAldre() {
    setKor(true);
    try {
      const n = await hamtaArkiv(setArkiv);
      setArkiv(`Klart: ${n.toLocaleString('sv-SE')} tippade hästar hämtade ur arkiven.`);
      setF(await tipsFacit({ farsk: true }));
    } catch (e) { setArkiv('Det gick inte att spara: ' + (e.message || 'okänt fel')); }
    setKor(false);
  }
  useEffect(() => {
    tipsFacit().then(setF).catch(() => setF({ fel: true }));
    bedomningFacit().then(setA).catch(() => {});
  }, []);
  if (!f) return null;
  const visas = alla ? f.rader : f.rader?.slice(0, 8);
  return (
    <section className="card pad bf" style={{ marginTop: 16 }}>
      <div className="hk2-kh"><h3>Tipsarnas facit</h3><span>{f.fel ? '' : `${f.antal || 0} tippade hästar med resultat`}</span></div>
      {f.fel ? (
        <div className="muted" style={{ fontSize: 14 }}>Tabellen tips_hastar finns inte ännu. Kör supabase/tips_hastar.sql i Supabase.</div>
      ) : !f.rader.length ? (
        <>
          <div className="muted" style={{ fontSize: 14 }}>Appen läser tipsen och noterar vilka hästar som tippas. Facit visas här när de första loppen är körda och resultaten finns i travdatabasen.</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
            <button className="btn alt" onClick={hamtaAldre} disabled={kor}>{kor ? 'Hämtar …' : 'Hämta äldre tips ur arkiven'}</button>
            {arkiv && <span className="muted" style={{ fontSize: 13 }}>{arkiv}</span>}
          </div>
        </>
      ) : (
        <>
          <div className="tf-tab">
            <div className="tf-h">Tipsare</div><div className="tf-h r">Spikar</div><div className="tf-h r">Skrällar</div><div className="tf-h r">Alla tippade</div>
            {a?.vinnare?.antal > 0 && (
              <div className="tf-rad ny">
                <div className="tf-namn">Analysen<small>statistisk vinnare · värdespel</small></div>
                <Ruta g={{ ...a.vinnare, vann: a.vinnare.vinst }} /><Ruta g={{ ...a.vardespel, vann: a.vardespel.vinst }} /><div className="tf-c tom">–</div>
              </div>
            )}
            {visas.map((x) => (
              <div key={x.kalla} className="tf-rad">
                <div className="tf-namn">{x.kalla}</div>
                <Ruta g={x.spik} /><Ruta g={x.skrall} /><Ruta g={x.alla} />
              </div>
            ))}
          </div>
          {f.rader.length > 8 && <button className="chip" style={{ marginTop: 10 }} onClick={() => setAlla(!alla)}>{alla ? 'Visa färre' : `Visa alla ${f.rader.length} tipsare`}</button>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
            <button className="btn alt" onClick={hamtaAldre} disabled={kor}>{kor ? 'Hämtar …' : 'Hämta äldre tips ur arkiven'}</button>
            {arkiv && <span className="muted" style={{ fontSize: 13 }}>{arkiv}</span>}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 10, lineHeight: 1.5 }}>
            Den stora siffran är hur ofta hästen vann. Under står antal hästar och vad 1 kr på var och en hade gett (på slutoddset).
            Alla tippade = alla hästar tipsaren lyfte fram, även de som inte kallades spik eller skräll. Rollen läses ut från orden runt hästnamnet och kan ibland bli fel.
            Få spel säger lite: vänta tills det finns ett hundratal per ruta.
          </div>
        </>
      )}
    </section>
  );
}
