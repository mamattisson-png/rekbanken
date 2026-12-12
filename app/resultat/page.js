'use client';
import { useEffect, useRef, useState } from 'react';
import { datumUtanResultat, hamtaResultat } from '@/lib/results';
import { fmtDate } from '@/lib/rek';

export default function Resultat() {
  const [datum, setDatum] = useState(null);
  const [logg, setLogg] = useState([]);
  const [kor, setKor] = useState(false);
  const [klara, setKlara] = useState(0);
  const [ifyllda, setIfyllda] = useState(0);
  const stopp = useRef(false);

  useEffect(() => { datumUtanResultat().then(setDatum); }, []);

  async function start() {
    setKor(true); stopp.current = false; setKlara(0); setIfyllda(0); setLogg([]);
    for (const d of datum) {
      if (stopp.current) break;
      let r;
      try { r = await hamtaResultat(d); } catch (e) { r = { error: String(e) }; }
      setKlara((n) => n + 1);
      if (r.ifyllda) setIfyllda((n) => n + r.ifyllda);
      setLogg((l) => [{ d, r }, ...l].slice(0, 200));
    }
    setKor(false);
    datumUtanResultat().then(setDatum);
  }

  const total = datum?.length || 0;
  return (
    <main>
      <div className="eyebrow">Resultat från ATG</div>
      <h1>Hämta resultat</h1>
      <p className="muted" style={{ maxWidth: 640 }}>
        Appen hämtar placeringen för varje häst du har en rek om och fyller i den på reken.
        Nya resultat hämtas automatiskt när du öppnar appen. Här kan du hämta alla gamla på en gång.
      </p>
      <section className="card pad" style={{ marginTop: 20 }}>
        {datum === null ? <div className="muted">Räknar…</div> : (
          <>
            <div style={{ fontSize: 17, marginBottom: 14 }}>
              <b>{total}</b> tävlingsdagar har rekar utan resultat.
            </div>
            {kor && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ height: 10, background: '#ebe8df', borderRadius: 6, overflow: 'hidden' }}>
                  <div style={{ width: `${total ? (klara / total) * 100 : 0}%`, height: '100%', background: '#16352a', transition: 'width .3s' }} />
                </div>
                <div className="muted" style={{ marginTop: 6 }}>{klara} av {total} dagar · {ifyllda} resultat ifyllda</div>
              </div>
            )}
            <div className="flex">
              <button className="btn" onClick={start} disabled={kor || !total}>{kor ? 'Hämtar…' : 'Hämta alla saknade resultat'}</button>
              {kor && <button className="btn alt" onClick={() => (stopp.current = true)}>Stoppa</button>}
            </div>
            {!kor && klara > 0 && <div className="msg" style={{ marginTop: 14 }}>Klart. {ifyllda} resultat ifyllda.</div>}
          </>
        )}
      </section>
      {logg.length > 0 && (
        <section className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
          {logg.map(({ d, r }) => (
            <div key={d} className="row" style={{ padding: '10px 20px', fontSize: 14 }}>
              <div style={{ width: 130 }}>{fmtDate(d)}</div>
              <div className={r.error ? '' : 'muted'} style={{ color: r.error ? '#8b1d1d' : undefined }}>
                {r.error ? r.error : `${r.ifyllda} av ${r.saknade} rekar fick resultat${r.flyttade ? ` (${r.flyttade} flyttade till rätt datum)` : ''}`}
              </div>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
