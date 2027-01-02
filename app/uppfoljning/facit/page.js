'use client';
import { useEffect, useMemo, useState } from 'react';
import AnalysFlikar from '@/components/AnalysFlikar';
import { hamtaMotorn } from '@/lib/motorn';

const kr = (x) => Math.round(x).toLocaleString('sv-SE') + ' kr';
const dec = (x) => (x == null || !isFinite(x) ? '–' : x.toFixed(2).replace('.', ','));
const proc = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–');
const dag = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
const ord = (n) => (n === 1 ? '1:a' : n === 2 ? '2:a' : n + ':e');
const SYS = [['varde', 'Värde'], ['analys', 'Analysen']];

// Linjer för pengarna över tid: spelat och tillbaka, summerat omgång för omgång
function Kurva({ punkter }) {
  if (punkter.length < 2) return null;
  const B = 600, H = 150, max = Math.max(1, ...punkter.flatMap((p) => [p.spelat, p.varde, p.analys]));
  const x = (i) => (i / (punkter.length - 1)) * B, y = (v) => H - (v / max) * (H - 8) - 4;
  const linje = (k) => punkter.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
  return (
    <svg viewBox={`0 0 ${B} ${H}`} className="fa-kurva" preserveAspectRatio="none" aria-hidden>
      <path d={linje('varde') + `L${B},${H}L0,${H}Z`} className="yta" />
      <path d={linje('spelat')} className="spelat" />
      <path d={linje('analys')} className="analys" />
      <path d={linje('varde')} className="varde" />
    </svg>
  );
}

// Facit: hur analysen har gått, omgång för omgång. Allt är sparat före start, inget räknas om i efterhand.
export default function Facit() {
  const [d, setD] = useState(null);
  const [filter, setFilter] = useState('Alla');
  const [oppen, setOppen] = useState(null);
  const [budget, setBudget] = useState(100);
  useEffect(() => { hamtaMotorn().then(setD).catch((e) => setD({ fel: e.message })); }, []);

  const lista = useMemo(() => (d?.omgangar || []).filter((o) => o.avd.length && (filter === 'Alla' || o.spel === filter)), [d, filter]);
  const klara = lista.filter((o) => o.komplett && o.system);
  const spelTyper = [...new Set((d?.omgangar || []).map((o) => o.spel))];
  const sum = useMemo(() => {
    const avd = klara.flatMap((o) => o.perAvd.filter((p) => p.vinnare != null));
    const s = { avd: avd.length, favA: avd.filter((p) => p.rankA === 1).length, favV: avd.filter((p) => p.rankV === 1).length, spelat: 0, varde: 0, analys: 0, punkter: [{ spelat: 0, varde: 0, analys: 0 }] };
    for (const o of [...klara].reverse()) {
      const x = o.system.find((z) => z.kr === budget); if (!x) continue;
      s.spelat += x.varde.kostnad; s.varde += x.varde.tillbaka; s.analys += x.analys.tillbaka;
      s.punkter.push({ spelat: s.spelat, varde: s.varde, analys: s.analys });
    }
    const v = klara.flatMap((o) => o.vard);
    s.vard = { antal: v.length, vann: v.filter((x) => x.vann).length, tillbaka: v.filter((x) => x.vann).reduce((t, x) => t + Number(x.odds), 0) };
    return s;
  }, [klara, budget]);

  return (
    <main style={{ maxWidth: 820 }}><AnalysFlikar />
      <div className="fa-topp">
        <h1>Analysens träffar</h1>
        <p>Analysens bedömning sparas minuterna före start i varje V-omgång. Efteråt jämförs den med vinnarna och ATG:s riktiga utdelning. Inget räknas om i efterhand.</p>
      </div>

      {!d ? <div className="muted">Hämtar …</div> : d.fel ? (
        <div className="fa-tom">{/motor_omgang/.test(d.fel) ? 'Facit är inte igång ännu. Kör supabase/motorn.sql i Supabase så börjar appen spara från nästa omgång.' : 'Kunde inte hämta facit: ' + d.fel}</div>
      ) : !lista.length ? (
        <div className="fa-tom">Inga omgångar sparade ännu. Den första fylls i minuterna före start i nästa V-spel.</div>
      ) : (<>
        <section className="fa-hero">
          <div className="fa-hero-top">
            <div>
              <div className="fa-etikett">Värde-system för {budget} kr varje omgång</div>
              <div className="fa-stor">{dec(sum.spelat ? sum.varde / sum.spelat : null)}<span> kr tillbaka per krona</span></div>
              <div className="fa-under">{kr(sum.spelat)} spelat · {kr(sum.varde)} tillbaka · Analysen {dec(sum.spelat ? sum.analys / sum.spelat : null)}</div>
            </div>
            <div className="fa-seg">{[100, 500].map((b) => <button key={b} type="button" className={budget === b ? 'on' : ''} onClick={() => setBudget(b)}>{b} kr</button>)}</div>
          </div>
          <Kurva punkter={sum.punkter} />
          <div className="fa-legend"><span className="l varde" />Värde<span className="l analys" />Analysen<span className="l spelat" />Spelat</div>
          <div className="fa-fakta">
            <div><b>{klara.length}</b><span>omgångar avgjorda</span></div>
            <div><b>{proc(sum.favA, sum.avd)}</b><span>analysens favorit vann<br />V-spelarnas: {proc(sum.favV, sum.avd)}</span></div>
            <div><b>{dec(sum.vard.antal ? sum.vard.tillbaka / sum.vard.antal : null)}</b><span>kr per krona på {sum.vard.antal} värdespel</span></div>
          </div>
        </section>

        <div className="fa-filter">{['Alla', ...spelTyper].map((t) => <button key={t} type="button" className={filter === t ? 'on' : ''} onClick={() => setFilter(t)}>{t}</button>)}</div>

        <div className="fa-lista">
          {lista.map((o) => {
            const x = o.system?.find((z) => z.kr === budget);
            const bast = x ? (x.varde.tillbaka >= x.analys.tillbaka ? x.varde : x.analys) : null;
            const open = oppen === o.game_id;
            return (
              <div key={o.game_id} className={'fa-omg' + (open ? ' open' : '')}>
                <button type="button" className="fa-rad" onClick={() => setOppen(open ? null : o.game_id)}>
                  <span className="fa-spel">{o.spel}</span>
                  <span className="fa-namn"><b>{o.bana}</b><small>{dag(o.datum)}{!o.komplett && (o.klar ? ' · ofullständig' : ' · pågår')}</small></span>
                  <span className="fa-prickar" title="Var vinnaren låg hos analysen">
                    {o.perAvd.map((p) => <i key={p.avd} className={p.vinnare == null ? '' : p.rankA === 1 ? 'a1' : p.rankA <= 3 ? 'a3' : 'ax'}>{p.vinnare == null ? '' : p.rankA}</i>)}
                  </span>
                  <span className="fa-res">{x ? <><b className={x.varde.tillbaka > x.varde.kostnad ? 'plus' : ''}>{kr(x.varde.tillbaka)}</b><small>{x.varde.basta} av {x.varde.n} rätt</small></> : <small>–</small>}</span>
                </button>
                {open && (
                  <div className="fa-detalj">
                    {o.system && (
                      <div className="fa-sys">
                        <div className="h" /><div className="h">Rätt</div><div className="h">Kostnad</div><div className="h">Tillbaka</div>
                        {o.system.flatMap((z) => SYS.map(([k, t]) => (
                          <div key={z.kr + k} className="fa-sysrad"><div>{t} {z.kr} kr<small>{z[k].form}</small></div><div>{z[k].basta} av {z[k].n}</div><div>{kr(z[k].kostnad)}</div><div className={z[k].tillbaka > z[k].kostnad ? 'plus' : ''}>{kr(z[k].tillbaka)}</div></div>
                        )))}
                      </div>
                    )}
                    <div className="fa-avd">
                      {o.perAvd.map((p) => (
                        <div key={p.avd}><span className={'fa-nr ' + (p.rankA === 1 ? 'a1' : p.rankA <= 3 ? 'a3' : 'ax')}>{p.avd}</span>{p.vinnare == null ? <span className="muted">Inte avgjord</span> : <span>Nr {p.vinnare} vann. Analysens {ord(p.rankA)} med {Math.round((p.chans || 0) * 100)} %, V-spelarnas {ord(p.rankV)} med {Math.round(p.vp || 0)} %.</span>}</div>
                      ))}
                    </div>
                    {o.vard.length > 0 && <div className="fa-vard">Värdespel: {o.vard.map((v) => `avd ${v.avd} nr ${v.nr} (odds ${String(v.odds).replace('.', ',')})${v.vann ? ' vann' : ''}`).join(', ')}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="fa-fot">Prickarna visar var vinnaren låg i analysen i varje avdelning: mörk = analysens favorit, ljus = bland de tre bästa. Värde väljer hästar efter chans men lutar mot dem som spelas lägre i V-spelet än chansen. Få omgångar säger lite, eftersom några stora utdelningar avgör mycket.</p>
      </>)}
    </main>
  );
}
