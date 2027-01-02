'use client';
import { useEffect, useMemo, useState } from 'react';
import AnalysFlikar from '@/components/AnalysFlikar';
import { hamtaMotorn } from '@/lib/motorn';

const kr = (x) => Math.round(x).toLocaleString('sv-SE') + ' kr';
const pct = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–');
const dag = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
const ord = (n) => (n === 1 ? '1:a' : n === 2 ? '2:a' : n + ':e');

// Facit: hur analysen har gått, omgång för omgång. Allt är sparat före start, inget räknas om i efterhand.
export default function Facit() {
  const [d, setD] = useState(null);
  const [filter, setFilter] = useState('Alla');
  const [oppen, setOppen] = useState(null);
  useEffect(() => { hamtaMotorn().then(setD).catch((e) => setD({ fel: e.message })); }, []);

  const lista = useMemo(() => (d?.omgangar || []).filter((o) => o.avd.length && (filter === 'Alla' || o.spel === filter)), [d, filter]);
  const klara = lista.filter((o) => o.komplett);
  const spelTyper = [...new Set((d?.omgangar || []).map((o) => o.spel))];
  const sum = useMemo(() => {
    const avd = klara.flatMap((o) => o.perAvd.filter((p) => p.vinnare != null));
    const s = { omg: klara.length, avd: avd.length, favA: avd.filter((p) => p.rankA === 1).length, favV: avd.filter((p) => p.rankV === 1).length, sys: {} };
    for (const o of klara) for (const x of o.system || []) for (const k of ['analys', 'varde']) {
      const t = (s.sys[x.kr + k] ||= { kostnad: 0, tillbaka: 0, alla: 0 });
      t.kostnad += x[k].kostnad; t.tillbaka += x[k].tillbaka; if (x[k].basta === x[k].n) t.alla++;
    }
    const v = klara.flatMap((o) => o.vard);
    s.vard = { antal: v.length, vann: v.filter((x) => x.vann).length, tillbaka: v.filter((x) => x.vann).reduce((t, x) => t + Number(x.odds), 0) };
    return s;
  }, [klara]);

  return (
    <main style={{ maxWidth: 820 }}><AnalysFlikar />
      <h1 style={{ margin: '4px 0 6px' }}>Så går analysen</h1>
      <p className="bf-omfang">Varje V-omgång sparas analysens bedömning av alla hästar några minuter före start. När omgången är avgjord jämförs den med facit. Systemen nedan byggs med samma regler som i Bygg system, från det som var känt före start, och utdelningen är ATG:s riktiga.</p>

      {!d ? <div className="muted">Hämtar …</div> : d.fel ? (
        <div className="card pad muted" style={{ fontSize: 14 }}>{/motor_omgang/.test(d.fel) ? 'Tabellen för facit finns inte ännu. Kör supabase/motorn.sql i Supabase så börjar appen spara från nästa omgång.' : 'Kunde inte hämta facit: ' + d.fel}</div>
      ) : !lista.length ? (
        <div className="card pad muted" style={{ fontSize: 14 }}>Inga omgångar sparade ännu. Den första fylls i några minuter före start i nästa V-spel.</div>
      ) : (<>
        <div className="fa-kpi">
          <div><b>{sum.omg}</b><span>omgångar avgjorda</span></div>
          <div><b>{pct(sum.favA, sum.avd)}</b><span>analysens favorit vann</span><small>V-spelarnas favorit: {pct(sum.favV, sum.avd)}</small></div>
          <div><b>{sum.sys['100varde'] ? (sum.sys['100varde'].tillbaka / sum.sys['100varde'].kostnad).toFixed(2).replace('.', ',') : '–'}</b><span>kr tillbaka per krona</span><small>Värde-system för 100 kr</small></div>
          <div><b>{sum.vard.antal ? (sum.vard.tillbaka / sum.vard.antal).toFixed(2).replace('.', ',') : '–'}</b><span>kr tillbaka per krona</span><small>{sum.vard.antal} värdespel, {sum.vard.vann} vann</small></div>
        </div>

        {klara.length > 0 && (
          <section className="card pad" style={{ marginBottom: 14 }}>
            <div className="hk2-kh"><h3>Alla system hittills</h3></div>
            <div className="fa-tab">
              <div className="h">System</div><div className="h r">Spelat</div><div className="h r">Tillbaka</div><div className="h r">Per krona</div><div className="h r">Alla rätt</div>
              {[100, 500].flatMap((b) => [['analys', 'Analysen'], ['varde', 'Värde']].map(([k, t]) => {
                const x = sum.sys[b + k]; if (!x) return null;
                return <div key={b + k} className="fa-rad"><div>{t} · {b} kr</div><div className="r">{kr(x.kostnad)}</div><div className="r">{kr(x.tillbaka)}</div><div className={'r ' + (x.tillbaka >= x.kostnad ? 'plus' : '')}>{(x.tillbaka / x.kostnad).toFixed(2).replace('.', ',')}</div><div className="r">{x.alla}</div></div>;
              }))}
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Analysen väljer efter vinstchans. Värde lutar mot hästar som spelas lägre i V-spelet än deras chans. Några omgångar säger lite: det avgörs av ett fåtal stora utdelningar, så titta på summan efter många omgångar.</div>
          </section>
        )}

        <div className="fa-filter">{['Alla', ...spelTyper].map((t) => <button key={t} type="button" className={filter === t ? 'on' : ''} onClick={() => setFilter(t)}>{t}</button>)}</div>

        {lista.map((o) => {
          const avg = o.perAvd.filter((p) => p.vinnare != null);
          const favA = avg.filter((p) => p.rankA === 1).length, topp3 = avg.filter((p) => p.rankA && p.rankA <= 3).length;
          const alla = o.system?.some((x) => x.varde.basta === x.varde.n || x.analys.basta === x.analys.n);
          return (
            <section key={o.game_id} className="card pad fa-omg">
              <div className="fa-huvud">
                <span className="fa-spel">{o.spel}</span><b>{o.bana}</b><span className="muted">{dag(o.datum)}</span>
                {!o.komplett && <span className="fa-tag">{o.klar ? 'Ofullständig' : 'Pågår'}</span>}
                {alla && <span className="fa-tag ok">Alla rätt</span>}
              </div>
              {avg.length > 0 && (
                <div className="fa-stapar">
                  <div><span>Analysens favorit vann</span><b>{favA} av {avg.length}</b><i><em style={{ width: (favA / avg.length) * 100 + '%' }} /></i></div>
                  <div><span>Vinnaren bland analysens tre bästa</span><b>{topp3} av {avg.length}</b><i><em style={{ width: (topp3 / avg.length) * 100 + '%' }} /></i></div>
                </div>
              )}
              {o.system && (
                <div className="fa-sys">
                  {o.system.map((x) => [['analys', 'Analysen'], ['varde', 'Värde']].map(([k, t]) => {
                    const s = x[k];
                    return (
                      <div key={x.kr + k} className={'fa-sysrad' + (s.basta === s.n ? ' ok' : '')}>
                        <span>{t} · {x.kr} kr</span>
                        <b>{s.basta} av {s.n} rätt</b>
                        <span className="muted">{s.form}</span>
                        <b className={s.tillbaka > s.kostnad ? 'plus' : ''}>{s.tillbaka ? kr(s.tillbaka) : '0 kr'}</b>
                      </div>
                    );
                  }))}
                </div>
              )}
              <button type="button" className="fa-mer" onClick={() => setOppen(oppen === o.game_id ? null : o.game_id)}>{oppen === o.game_id ? 'Dölj avdelningarna' : 'Visa avdelningarna'}</button>
              {oppen === o.game_id && (
                <div className="fa-avd">
                  {o.perAvd.map((p) => (
                    <div key={p.avd}><b>Avd {p.avd}</b>{p.vinnare == null ? <span className="muted">inte avgjord</span> : <span>Vann nr {p.vinnare}: analysens {ord(p.rankA)} ({Math.round((p.chans || 0) * 100)} %), V-spelarnas {ord(p.rankV)} ({Math.round(p.vp || 0)} %)</span>}</div>
                  ))}
                  {o.vard.length > 0 && <div><b>Värdespel</b><span>{o.vard.map((v) => `avd ${v.avd} nr ${v.nr} (${String(v.odds).replace('.', ',')})${v.vann ? ' vann' : ''}`).join(' · ')}</span></div>}
                </div>
              )}
            </section>
          );
        })}
      </>)}
    </main>
  );
}
