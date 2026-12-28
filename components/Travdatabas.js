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
  // Hur många år bakåt. Tre år är standard. Fler år kräver mer utrymme i databasen (gratisnivån har 500 MB).
  const [ar, setAr] = useState(() => { try { return Number(localStorage.getItem('travdata-ar')) || 3; } catch { return 3; } });
  const antal = ar === 3 ? DAGAR_BAKAT : ar * 365;
  const valjAr = (n) => { setAr(n); try { localStorage.setItem('travdata-ar', String(n)); } catch {} };
  // Ungefär 0,67 kB per start i databasen, med index (318 MB för 473 000 starter, tre år)
  const perDag = st?.dagar ? st.starter / st.dagar : 500;
  const extraMB = Math.max(0, Math.round(((antal - (st?.dagar || 0)) * perDag * 0.67) / 1000));

  const uppdatera = () => hamtaStatus().then(setSt);
  useEffect(() => { uppdatera(); }, []);

  async function start() {
    setKor(true); stopp.current = false; setFel([]); setProg({ i: 0, av: 0, starter: 0 });
    let summa = 0;
    await fyllI({
      antal,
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
        bevakning och spaningar. Den sparar så många år bakåt som du väljer nedan, tre år som standard. Att hämta tre år första gången tar ungefär 45 minuter, och varje år till ungefär 15 minuter. Låt sidan vara öppen under tiden. Du kan pausa och fortsätta senare.
        Därefter fylls nya dagar i automatiskt när du öppnar Omgång.
      </p>
      {st === null ? <div className="muted">Räknar…</div> : (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0 14px' }}>
          {[['Dagar', st.dagar >= antal ? `${tal(st.dagar)} (alla ${ar} åren)` : `${tal(st.dagar)} av ${tal(antal)}`], ...(st.medStam != null ? [['Med alla uppgifter', st.medStam >= Math.min(st.dagar, antal) ? 'Klart ✓' : `${tal(st.medStam)} av ${tal(Math.min(st.dagar, antal))}`]] : []), ['Starter', tal(st.starter)], ['Senaste dag', st.senast ? fmtDate(st.senast) : '–']].map(([a, b]) => (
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
      <div className="td-ar">
        <span>Hur långt bakåt</span>
        {[3, 4, 5].map((n) => <button key={n} type="button" className={'chip' + (ar === n ? ' on' : '')} onClick={() => valjAr(n)} disabled={kor}>{n} år</button>)}
      </div>
      {ar > 3 && <div className="msg err" style={{ margin: '0 0 12px', fontSize: 13 }}>{ar} år tar ungefär {tal(extraMB)} MB till i databasen. Gratisnivån i Supabase har 500 MB, och blir den full slutar Rekbanken spara, även dina rekar. Kontrollera Database size under Usage i Supabase innan du hämtar.</div>}
      <div className="flex">
        <button className="btn" onClick={start} disabled={kor || st === null}>{kor ? 'Hämtar…' : st?.dagar && st.dagar < antal ? `Hämta saknade dagar (${ar} år)` : st?.dagar ? 'Hämta saknade dagar' : `Hämta de senaste ${ar} åren`}</button>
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
