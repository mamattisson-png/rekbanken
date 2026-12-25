'use client';
import { useEffect, useState } from 'react';
import { gruppera, distansKlass, farStatistik, procent, underlagText } from '@/lib/travstat';

// Hästens resultat uppdelat per startmetod, distans och bana, och hur avkommorna efter fadern går.
// Bygger på travdatabasen (senaste året).
function Tabell({ rubrik, rader }) {
  if (!rader.length) return null;
  return (
    <div style={{ marginTop: 10 }}>
      <div className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em' }}>{rubrik}</div>
      <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse', marginTop: 4 }}>
        <tbody>
          {rader.map((g) => (
            <tr key={g.namn} style={{ borderTop: '1px solid #f1efe8' }}>
              <td style={{ padding: '5px 0' }}>{g.namn}</td>
              <td style={{ textAlign: 'right', color: '#5b6b63', whiteSpace: 'nowrap' }}>{g.starter} st · {g.segrar}-{g.andra}-{g.tredje}</td>
              <td style={{ textAlign: 'right', fontWeight: 700, width: 54, color: g.segrar ? '#14532d' : '#5b6b63' }}>{procent(g.segrar, g.starter)} %</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ResultatUppdelat({ starter, inbaddad }) {
  if (!starter || starter.length < 2) return null;
  const metod = gruppera(starter, (s) => s.startmetod ? s.startmetod + 'start' : null);
  const ordning = ['Kort', 'Medel', 'Lång'];
  const dist = gruppera(starter, (s) => distansKlass(s.distans)).sort((a, b) => ordning.indexOf(a.namn.split(' ')[0]) - ordning.indexOf(b.namn.split(' ')[0]));
  const banor = gruppera(starter, (s) => (s.land && s.land !== 'SE' ? `${s.bana} (${s.land})` : s.bana)).slice(0, 5);
  const underlag = gruppera(starter, (s) => underlagText(s.underlag));
  const galopper = starter.filter((s) => s.galopp || s.res === 'galopp').length;
  return (
    <section className={inbaddad ? '' : 'card pad'}>
      {!inbaddad && <div style={{ fontWeight: 700 }}>Resultat uppdelat</div>}
      <div className="muted" style={{ fontSize: 12 }}>{starter.length} starter senaste året · segrar-andra-tredje · vinstprocent</div>
      <Tabell rubrik="Startmetod" rader={metod} />
      <Tabell rubrik="Distans" rader={dist} />
      <Tabell rubrik="Banor" rader={banor} />
      <Tabell rubrik="Banans underlag" rader={underlag} />
      {starter.some((s) => s.galopp != null) && <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>Galopp i {galopper} av {starter.length} starter.</div>}
    </section>
  );
}

export function Stam({ far, morfar }) {
  const [st, setSt] = useState(null);
  useEffect(() => { let av = false; farStatistik(far).then((d) => { if (!av) setSt(d); }); return () => { av = true; }; }, [far]);
  if (!far) return null;
  const del = (s, v) => (s >= 20 ? `${procent(v, s)} %` : '–');
  return (
    <section className="card pad">
      <div style={{ fontWeight: 700 }}>Stam</div>
      <div style={{ fontSize: 14, marginTop: 6 }}>Far: <b>{far}</b>{morfar ? <> · Morfar: <b>{morfar}</b></> : null}</div>
      {st && st.starter >= 20 ? (
        <>
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Avkommor efter {far} i travdatabasen: {st.hastar} hästar, {st.starter} starter, vinner {procent(st.segrar, st.starter)} %.</div>
          <div className="flex" style={{ gap: 8, marginTop: 8 }}>
            {[['Kort', st.starter_kort, st.segrar_kort], ['Medel', st.starter_medel, st.segrar_medel], ['Lång', st.starter_lang, st.segrar_lang]].map(([n, s, v]) => (
              <div key={n} style={{ background: '#f4f2ec', borderRadius: 10, padding: '6px 12px', textAlign: 'center' }}>
                <div className="muted" style={{ fontSize: 11 }}>{n}</div><b>{del(s, v)}</b>
              </div>
            ))}
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 6 }}>Vinstprocent per distans. Kort är under 1 900 m, lång 2 500 m och mer.</div>
        </>
      ) : st !== undefined && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>För lite data om avkommorna än. Statistiken växer när travdatabasen fylls på.</div>}
    </section>
  );
}
