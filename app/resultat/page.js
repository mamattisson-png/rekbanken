'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useRef, useState } from 'react';
import { datumUtanResultat, hamtaResultat, saknadeRekar, bytNamn } from '@/lib/results';
import { fmtDate } from '@/lib/rek';
import { supabase } from '@/lib/supabase';
import Travdatabas from '@/components/Travdatabas';

export default function Resultat() {
  const [datum, setDatum] = useState(null);
  const [logg, setLogg] = useState([]);
  const [kor, setKor] = useState(false);
  const [klara, setKlara] = useState(0);
  const [ifyllda, setIfyllda] = useState(0);
  const stopp = useRef(false);
  const [saknas, setSaknas] = useState(null); // rekar utan resultat, med förklaring
  const [visaSaknas, setVisaSaknas] = useState(false);
  const laddaSaknas = () => saknadeRekar().then(setSaknas).catch(() => setSaknas([]));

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
    if (visaSaknas) laddaSaknas();
  }

  async function laddaNer() {
    const alla = {};
    for (const t of ['reks', 'anteckningar']) {
      alla[t] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from(t).select('*').order('id').range(from, from + 999);
        alla[t].push(...(data || []));
        if (!data || data.length < 1000) break;
      }
    }
    const blob = new Blob([JSON.stringify({ skapad: new Date().toISOString(), ...alla }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `rekbanken-backup-${new Date().toLocaleDateString('sv-SE')}.json`;
    a.click();
  }

  const total = datum?.length || 0;
  return (
    <main><Tillbaka />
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
              <b>{total}</b> {total === 1 ? 'tävlingsdag' : 'tävlingsdagar'} har rekar utan resultat.
            </div>
            {kor && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ height: 10, background: '#ebe8df', borderRadius: 6, overflow: 'hidden' }}>
                  <div className="stapel" style={{ width: `${total ? (klara / total) * 100 : 0}%`, height: '100%', background: '#16352a', transition: 'width .3s' }} />
                </div>
                <div className="muted" style={{ marginTop: 6 }}>{klara} av {total} dagar · {ifyllda} resultat ifyllda</div>
              </div>
            )}
            <div className="flex">
              <button className="btn" onClick={start} disabled={kor || !total}>{kor ? 'Hämtar…' : 'Hämta alla saknade resultat'}</button>
              {kor && <button className="btn alt" onClick={() => (stopp.current = true)}>Stoppa</button>}
            </div>
            {!kor && klara > 0 && <div className="msg" style={{ marginTop: 14 }}>Klart. {ifyllda} resultat ifyllda.</div>}
            {total > 0 && !kor && (
              <button type="button" className="tillbaka-lank" style={{ marginTop: 12 }} onClick={() => { setVisaSaknas((v) => !v); if (!saknas) laddaSaknas(); }}>
                {visaSaknas ? 'Dölj' : 'Visa'} vilka rekar som saknar resultat och varför
              </button>
            )}
            {visaSaknas && (
              <div style={{ marginTop: 10 }}>
                {saknas === null ? <div className="muted">Letar…</div> : saknas.length === 0 ? <div className="muted">Inga rekar saknar resultat.</div> : saknas.map((r) => (
                  <div key={r.id} style={{ padding: '10px 0', borderTop: '1px solid #ebe8df', fontSize: 14 }}>
                    <div><b>{r.horse}</b> <span className="muted">· {fmtDate(r.race_date)}{r.track ? ' · ' + r.track : ''}{r.result ? ' · resultat ' + r.result : ''}</span></div>
                    <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{r.orsak}</div>
                    {r.forslag && (
                      <button type="button" className="btn alt" style={{ marginTop: 6, padding: '6px 12px', fontSize: 13 }}
                        onClick={async () => { const x = await bytNamn(r.id, r.forslag.hast, r.race_date); if (x?.error) alert(x.error); laddaSaknas(); datumUtanResultat().then(setDatum); }}>
                        Byt till {r.forslag.hast} ({r.forslag.bana}{r.forslag.lopp ? ' lopp ' + r.forslag.lopp : ''})
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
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
      <Travdatabas />
      <section className="card pad" style={{ marginTop: 24 }}>
        <div style={{ fontWeight: 600 }}>Backup</div>
        <p className="muted" style={{ marginTop: 4 }}>Ladda ner alla dina rekar och anteckningar som en fil att spara på datorn eller i molnet.</p>
        <button className="btn alt" onClick={laddaNer}>Ladda ner backup</button>
      </section>
    </main>
  );
}
