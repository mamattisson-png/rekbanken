'use client';
import { useEffect, useRef, useState } from 'react';
import { fmtDate } from '@/lib/rek';
import { DAGAR_BAKAT, fyllI, status as hamtaStatus } from '@/lib/travdata';

const tal = (n) => Number(n || 0).toLocaleString('sv-SE');

// Ruta på Resultat: hämtar det senaste årets svenska travstarter till travdatabasen
export default function Travdatabas() {
  const [st, setSt] = useState(null);
  const [kor, setKor] = useState(false);
  const [prog, setProg] = useState(null);
  const [fel, setFel] = useState([]);
  const stopp = useRef(false);

  const uppdatera = () => hamtaStatus().then(setSt);
  useEffect(() => { uppdatera(); }, []);

  async function start() {
    setKor(true); stopp.current = false; setFel([]); setProg({ i: 0, av: 0, starter: 0 });
    let summa = 0;
    await fyllI({
      stopp: () => stopp.current,
      onDag: (d) => {
        if (d.error) setFel((f) => [{ datum: d.datum, text: d.error }, ...f].slice(0, 20));
        else summa += d.starter;
        setProg({ i: d.i, av: d.av, starter: summa, datum: d.datum });
        if (d.i % 10 === 0) uppdatera();
      }
    });
    setKor(false); uppdatera();
  }

  if (st?.saknasTabell) {
    return (
      <section className="card pad" style={{ marginTop: 24 }}>
        <div style={{ fontWeight: 600 }}>Travdatabasen</div>
        <div className="msg err" style={{ marginTop: 8 }}>Tabellerna finns inte än – kör SQL-filen supabase/travdata.sql i Supabase (SQL Editor).</div>
      </section>
    );
  }

  const procent = prog?.av ? Math.round((prog.i / prog.av) * 100) : 0;
  return (
    <section id="travdatabasen" className="card pad" style={{ marginTop: 24, scrollMarginTop: 80 }}>
      <div style={{ fontWeight: 600 }}>Travdatabasen</div>
      <p className="muted" style={{ marginTop: 4, maxWidth: 680 }}>
        Alla travstarter från ATG i Sverige, Norge, Finland, Danmark och Frankrike: häst, kusk, tränare, placering, odds, tid, skor, vagn, stam, klass, spelprocent och galopp. Grunden för sök på kuskar och tränare,
        bevakning och spaningar. Den sparar de senaste tre åren, ungefär {DAGAR_BAKAT} dagar. Att hämta alltihop första gången tar ungefär 45 minuter. Låt sidan vara öppen under tiden. Du kan pausa och fortsätta senare.
        Därefter fylls nya dagar i automatiskt när du öppnar Omgång.
      </p>
      {st === null ? <div className="muted">Räknar…</div> : (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0 14px' }}>
          {[['Dagar', st.dagar >= DAGAR_BAKAT ? `${tal(st.dagar)} (alla tre åren)` : `${tal(st.dagar)} av ${DAGAR_BAKAT}`], ...(st.medStam != null ? [['Med alla uppgifter', st.medStam >= Math.min(st.dagar, DAGAR_BAKAT) ? 'Klart ✓' : `${tal(st.medStam)} av ${tal(Math.min(st.dagar, DAGAR_BAKAT))}`]] : []), ['Starter', tal(st.starter)], ['Senaste dag', st.senast ? fmtDate(st.senast) : '–']].map(([a, b]) => (
            <div key={a} style={{ background: '#f4f2ec', borderRadius: 10, padding: '8px 14px' }}><div className="muted" style={{ fontSize: 12 }}>{a}</div><b style={{ fontSize: 18 }}>{b}</b></div>
          ))}
        </div>
      )}
      {kor && prog && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ height: 10, background: '#ebe8df', borderRadius: 6, overflow: 'hidden' }}>
            <div className="stapel" style={{ width: `${procent}%`, height: '100%', background: '#16352a', transition: 'width .3s' }} />
          </div>
          <div className="muted" style={{ marginTop: 6 }}>{prog.av ? `${prog.i} av ${prog.av} dagar` : 'Startar…'}{prog.datum ? ` · ${fmtDate(prog.datum)}` : ''} · {tal(prog.starter)} starter sparade</div>
        </div>
      )}
      <div className="flex">
        <button className="btn" onClick={start} disabled={kor || st === null}>{kor ? 'Hämtar…' : st?.dagar ? 'Hämta saknade dagar' : 'Hämta de senaste tre åren'}</button>
        {kor && <button className="btn alt" onClick={() => (stopp.current = true)}>Pausa</button>}
      </div>
      {!kor && prog?.av > 0 && <div className="msg" style={{ marginTop: 14 }}>{prog.i >= prog.av ? 'Klart.' : 'Pausat.'} {tal(prog.starter)} starter sparade.</div>}
      {!kor && prog && prog.av === 0 && <div className="msg" style={{ marginTop: 14 }}>Alla dagar är redan hämtade.</div>}
      {fel.length > 0 && (
        <div className="muted" style={{ marginTop: 12, fontSize: 13 }}>
          {fel.length} {fel.length === 1 ? 'dag' : 'dagar'} gick inte att hämta och provas igen nästa gång: {fel.slice(0, 5).map((f) => fmtDate(f.datum)).join(', ')}{fel.length > 5 ? '…' : ''}
          <div style={{ color: '#8b1d1d' }}>{fel[0].text}</div>
        </div>
      )}
    </section>
  );
}
