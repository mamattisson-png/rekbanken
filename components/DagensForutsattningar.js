'use client';
import { useEffect, useMemo, useState } from 'react';
import { analysera, oversikt, jamforLopp, placering, skorText } from '@/lib/forutsattningar';
import { underlagText } from '@/lib/travstat';
import { ResultatUppdelat } from '@/components/HastStatistik';

const kr = (n) => Number(n).toLocaleString('sv-SE') + ' kr';
const grad = (t) => String(Math.round(t)).replace('-', '−') + '°';

function Platser({ lista }) {
  return (
    <span className="df-ps">
      {lista.map((p, i) => <span key={i} className={'df-p' + (p === 'g' ? ' gal' : typeof p === 'number' && p >= 1 && p <= 3 ? ' ok' : '')}>{p === 0 ? '0' : p}</span>)}
    </span>
  );
}

function Rad({ r }) {
  return (
    <div className="df-r">
      <div><div className="df-rn">{r.etikettText}{r.galopprisk && <span className="df-gr">galopprisk</span>}</div><div className="df-rt">{r.stat}</div></div>
      <Platser lista={(r.chips || []).slice(0, 6)} />
    </div>
  );
}

// Dagens väder för hela dagen: regn i mm och medeltemperatur (samma mått som för gamla starter)
function dagsVader(timmar, datum) {
  const h = (timmar || []).filter((x) => x.t.startsWith(datum));
  if (!h.length) return null;
  return { regn: h.reduce((s, x) => s + (x.regn || 0), 0), temp: h.reduce((s, x) => s + x.temp, 0) / h.length };
}

function Jamfor({ idag, lista, valdFran }) {
  const forval = useMemo(() => lista.slice(0, 12).find((x) => x.plats && x.plats <= 3) || lista[0], [lista]);
  const nyckel = (x) => x.race_id || x.datum + x.bana;
  const [vald, setVald] = useState(null);
  useEffect(() => { if (valdFran) { const x = lista.find((y) => y.datum === valdFran.datum); if (x) setVald(nyckel(x)); } }, [valdFran, lista]);
  const valt = lista.find((x) => nyckel(x) === vald) || forval;
  const j = useMemo(() => jamforLopp(idag, valt, lista), [idag, valt, lista]);
  const kort = (d) => { const [, m, dd] = d.split('-'); return `${Number(dd)}/${Number(m)}`; };
  const pk = (s) => { const p = placering(s); return p === 'g' ? 'gal' : p ? p + ':a' : '0'; };
  return (
    <div className="df-jmf-box" id="jamfor">
      <div style={{ fontWeight: 700, fontSize: 17 }}>Jämför ett lopp med dagens</div>
      <div className="muted" style={{ fontSize: 13 }}>Välj ett av hästens lopp, till exempel ett där den gick bra, och se vad som är likadant och vad som skiljer idag.</div>
      <div className="df-jmf-grid">
        <div>
          <div className="muted" style={{ fontSize: 12, margin: '10px 0 6px' }}>Tryck på ett lopp (eller på en punkt i formkurvan)</div>
          <div className="df-jmf-lista">
            {lista.slice(0, 12).map((s) => (
              <button key={s.race_id || s.datum} onClick={() => setVald(nyckel(s))} className={'df-jmf-val' + (nyckel(s) === nyckel(valt) ? ' vald' : '')}>
                <span>{kort(s.datum)}</span><span className="bana">{s.bana}</span>
                <span className={'df-jmf-pl' + (s.plats && s.plats <= 3 ? ' ok' : placering(s) === 'g' ? ' gal' : '')}>{pk(s)}</span>
              </button>
            ))}
          </div>
        </div>
        <div style={{ minWidth: 0, overflowX: 'auto' }}>
          <table className="df-jmf">
            <thead><tr><th></th><th>VALT LOPP · {kort(valt.datum)}, {valt.bana}</th><th className="idag">IDAG · {kort(idag.datum)}, {idag.bana}</th><th></th></tr></thead>
            <tbody>
              {j.rader.map((r) => (
                <tr key={r.namn}>
                  <td className="nm">{r.namn}</td><td>{r.v || '–'}</td><td className={r.saknas ? 'muted' : ''}>{r.i || '–'}</td>
                  <td className="tk"><span className={'df-tk' + (r.tecken === '=' ? ' lika' : r.tecken === '≠' ? ' olika' : '')}>{r.tecken}</span>{r.kommentar && <span className="kom">{r.kommentar}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="df-jmf-slut">
            <b>{j.lika} {j.lika === 1 ? 'sak är likadan' : 'saker är likadana'}</b> som när hästen {valt.plats ? `blev ${j.platsText}` : `slutade (${j.platsText})`} på {valt.bana}, <b>{j.olika} skiljer</b>.
            {j.viktiga.length > 0 && ` Störst skillnad: ${j.viktiga.join(' och ')}.`}
            {j.saknas.length > 0 && ` ${j.saknas.join(' och ').replace(/^./, (c) => c.toUpperCase())} visas när de är anmälda.`}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DagensForutsattningar({ starter, nasta, jamfor, stangJamfor, valjJamfor }) {
  const [vader, setVader] = useState({});
  const [idagVader, setIdagVader] = useState(null);

  // Vädret för hästens gamla starter, ett anrop för alla
  useEffect(() => {
    const par = [...new Set((starter || []).filter((s) => s.bana && s.datum && (!s.land || s.land === 'SE')).slice(0, 60).map((s) => `${s.bana}|${s.datum}`))];
    if (!par.length) return;
    let av = false;
    fetch('/api/vader/dagar?d=' + encodeURIComponent(par.join(','))).then((r) => r.json()).then((d) => { if (!av) setVader(d.dagar || {}); }).catch(() => {});
    return () => { av = true; };
  }, [starter]);
  useEffect(() => {
    if (!nasta?.bana || !nasta?.datum) return;
    let av = false;
    fetch(`/api/vader?bana=${encodeURIComponent(nasta.bana)}&datum=${nasta.datum}`).then((r) => r.json()).then((d) => { if (!av) setIdagVader(dagsVader(d.timmar, nasta.datum)); }).catch(() => {});
    return () => { av = true; };
  }, [nasta?.bana, nasta?.datum]);

  const medVader = useMemo(() => (starter || []).map((s) => ({ ...s, vader: vader[`${s.bana}|${s.datum}`] || null })), [starter, vader]);
  const idag = useMemo(() => nasta && !nasta.struken ? { ...nasta, vader: idagVader } : null, [nasta, idagVader]);
  const a = useMemo(() => (idag ? analysera(medVader, idag) : null), [medVader, idag]);
  const o = useMemo(() => (!idag ? oversikt(medVader) : null), [medVader, idag]);
  const jamforStart = jamfor ? medVader.find((s) => s.datum === jamfor.datum && s.bana === jamfor.bana) || jamfor : null;

  if (!starter) return null;
  if (!a && !o) return <ResultatUppdelat starter={starter} />;

  const nyaK = new Set((a?.nytt || []).map((x) => x.k));
  // Dagens villkor som en tydlig tabell: rubrik, värde, och om det är nytt
  const fakta = idag ? [
    ['Bana', idag.bana, false],
    ['Distans', idag.distans && `${idag.distans.toLocaleString('sv-SE')} m`, nyaK.has('dist')],
    ['Start', idag.startmetod && idag.startmetod + 'start', nyaK.has('metod')],
    ['Spår', idag.spar && `${idag.spar}${idag.tillagg ? `, +${idag.tillagg} m` : ', inget tillägg'}`, nyaK.has('spar') || nyaK.has('tillagg')],
    ['Kusk', idag.kusk, nyaK.has('kusk')],
    ['Underlag', underlagText(idag.underlag), nyaK.has('underlag')],
    ['Skor', skorText(idag.skor), nyaK.has('skor')],
    ['Vagn', idag.vagn, nyaK.has('vagn')],
    ['Väder', idagVader && `${idagVader.regn >= 1 ? 'Regn' : 'Uppehåll'}, ${grad(idagVader.temp)}`, false],
    ['Klass', idag.klass_max && `≤ ${kr(idag.klass_max)}`, nyaK.has('klass')]
  ].filter((c) => c[1]) : [];
  const resultat = idag?.resultat && (/^\d+$/.test(idag.resultat) ? idag.resultat + ':a' : idag.resultat);
  const datumText = idag && new Date(idag.datum + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
  const visa = a || o;

  return (
    <section className="card pad df" id="forutsattningar">
      <div className="df-rub">
        <div style={{ fontWeight: 700, fontSize: 18 }}>{idag ? 'Dagens lopp' : 'Hästens framgång'}{resultat && <span className="df-res">Kört · {resultat}</span>}</div>
        <span className="muted" style={{ fontSize: 13 }}>{idag ? `${datumText} · ${idag.avd || ''} · jämfört med ${visa.antal} starter senaste året` : `${visa.antal} starter senaste året · ingen anmäld start just nu`}</span>
      </div>
      {fakta.length > 0 && (
        <div className="df-fakta">
          {fakta.map(([rub, v, ny]) => (
            <div key={rub} className={'df-f' + (ny ? ' ny' : '')}><span>{rub}{ny && <em>nytt</em>}</span><b>{v}</b></div>
          ))}
        </div>
      )}
      {a && !a.gynnar.length && !a.missgynnar.length && (
        <div className="df-lika">Inget av dagens villkor sticker ut. Hästen har gått ungefär lika oavsett villkor: topp 3 i {a.topp3Alla} av {a.antal}, snittplacering {a.snittAlla}.</div>
      )}
      {!(a && !a.gynnar.length && !a.missgynnar.length) && <div className="df-tva">
        <div className="df-kol gyn">
          <h3>▲ {idag ? 'GYNNAR HÄSTEN' : 'GÅR BÄST'}</h3>
          {visa.gynnar.length ? visa.gynnar.map((r) => <Rad key={r.k} r={r} />) : <div className="df-rt">Inget av dagens villkor har gått tydligt bättre än vanligt.</div>}
        </div>
        <div className="df-kol mis">
          <h3>▼ {idag ? 'MISSGYNNAR HÄSTEN' : 'GÅR SÄMST'}</h3>
          {visa.missgynnar.length ? visa.missgynnar.map((r) => <Rad key={r.k} r={r} />) : <div className="df-rt">Inget av dagens villkor har gått tydligt sämre än vanligt.</div>}
        </div>
      </div>}
      {a?.neutral.length > 0 && (
        <details className="df-neutral">
          <summary>Spelar ingen tydlig roll: {a.neutral.map((r) => r.etikettText.split(' · ').join(', ')).join(', ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</summary>
          {a.neutral.map((r) => <div key={r.k} className="df-nr"><span>{r.etikettText.split(' · ').join(', ')}</span><span>{r.stat.replace(' · samma starter', '')}</span></div>)}
        </details>
      )}
      <div className="df-neu">Rutorna är placeringarna när villkoret gällde, senaste först: <span className="df-p ok">1</span> topp 3, <span className="df-p gal">g</span> galopp, <span className="df-p">0</span> utanför pris. Varje villkor jämförs med hästens starter utan det.</div>

      {a?.nytt.length > 0 && (
        <div className="df-trend">
          <h3>NYTT IDAG – KAN BRYTA TRENDEN</h3>
          <div className="df-sen">Senaste fyra: <Platser lista={a.senaste} /> <span style={{ color: '#a9c2b6' }}>{a.formSvag ? 'svag form' : ''}</span></div>
          {a.nytt.map((x, i) => (
            <div key={x.k} className="df-ti">
              <span className="df-n">{i + 1}</span>
              <div><b>{x.rubrik}</b>{x.riktning === 'minus' && <span style={{ color: '#f0a35e' }}> – emot</span>}<small>{x.text}</small></div>
              <Platser lista={x.chips || []} />
            </div>
          ))}
          {a.slutsats && <div className="df-slut">{a.slutsats.text}{a.slutsats.emot?.length ? `, men ${a.slutsats.emot.join(' och ').toLowerCase()} talar emot.` : '.'}</div>}
        </div>
      )}

      {idag && medVader.some((x) => x.datum < idag.datum) && <Jamfor idag={idag} lista={medVader.filter((x) => x.datum < idag.datum)} valdFran={jamforStart} />}

      <details className="df-alla">
        <summary>Visa alla siffror</summary>
        <ResultatUppdelat starter={starter} inbaddad />
      </details>
    </section>
  );
}
