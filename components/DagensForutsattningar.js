'use client';
import { useEffect, useMemo, useState } from 'react';
import { analysera, oversikt, jamforLopp, placering, skorText } from '@/lib/forutsattningar';
import { underlagText } from '@/lib/travstat';
import { ResultatUppdelat } from '@/components/HastStatistik';
import Link from 'next/link';
import { nedrakningText } from '@/components/Nedrakning';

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

const idagStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
const dagEtikett = (datum) => {
  const idag = idagStr(), imorgon = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  if (datum === idag) return 'Idag';
  if (datum === imorgon) return 'Imorgon';
  return new Date(datum + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'short' });
};
const klockslag = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' }) : '');
const oddsText = (o) => (o ? String(Number(o) >= 100 ? Math.round(o) : Number(o).toFixed(2)).replace('.', ',') : null);

function Lista({ titel, klass, rader, tom }) {
  return (
    <div className={'df-kol2 ' + klass}>
      <h3>{titel}</h3>
      {rader.length ? rader.map((r) => (
        <div key={r.k} className="df-r">
          <div>
            <div className="df-rn">{r.etikettText}{r.nytt && <span className="df-nytt">nytt idag</span>}{r.galopprisk && <span className="df-gr">galopprisk</span>}</div>
            <div className="df-rt">{r.stat}</div>
          </div>
          <Platser lista={(r.chips || []).slice(0, 6)} />
        </div>
      )) : <div className="df-rt" style={{ padding: '8px 0' }}>{tom}</div>}
    </div>
  );
}

export default function DagensForutsattningar({ starter, nasta, jamfor, mitten }) {
  const [vader, setVader] = useState({});
  const [idagVader, setIdagVader] = useState(null);
  const [, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 30000); return () => clearInterval(t); }, []);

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

  // För och emot: nya saker märks i listorna i stället för i en egen ruta
  const { forLista, emotLista, nyttNoll } = useMemo(() => {
    if (!a) return { forLista: [], emotLista: [], nyttNoll: [] };
    const nyK = new Map(a.nytt.map((x) => [x.k, x]));
    const arNy = (r) => (r.kAlla || [r.k]).some((k) => nyK.has(k));
    const forL = a.gynnar.map((r) => ({ ...r, nytt: arNy(r) }));
    const emotL = a.missgynnar.map((r) => ({ ...r, nytt: arNy(r) }));
    const tagna = new Set([...a.gynnar, ...a.missgynnar, ...a.neutral].flatMap((r) => r.kAlla || [r.k]));
    const noll = [];
    for (const x of a.nytt) {
      if (tagna.has(x.k)) continue;
      const rad = { k: 'ny-' + x.k, etikettText: x.rubrik, stat: x.text, chips: x.chips, nytt: true };
      if (x.riktning === 'plus') forL.push(rad); else if (x.riktning === 'minus') emotL.push(rad); else noll.push(x.rubrik);
    }
    return { forLista: forL, emotLista: emotL, nyttNoll: noll };
  }, [a]);

  if (!idag && !o) return <>{mitten}{starter?.length ? <ResultatUppdelat starter={starter} /> : null}</>;

  const nyaK = new Set((a?.nytt || []).map((x) => x.k));
  const nyTxt = new Map((a?.nytt || []).map((x) => [x.k, `Nytt jämfört med de tre senaste starterna. ${x.text}`]));
  const villkor = idag ? [
    [idag.distans && `${idag.distans.toLocaleString('sv-SE')} m`, nyaK.has('dist'), nyTxt.get('dist')],
    [idag.startmetod && idag.startmetod + 'start', nyaK.has('metod'), nyTxt.get('metod')],
    [idag.spar && `Spår ${idag.spar}${idag.tillagg ? ` · +${idag.tillagg} m` : ''}`, nyaK.has('spar') || nyaK.has('tillagg'), nyTxt.get('spar') || nyTxt.get('tillagg')],
    [idag.kusk, nyaK.has('kusk'), nyTxt.get('kusk')],
    [underlagText(idag.underlag), nyaK.has('underlag'), nyTxt.get('underlag')],
    [skorText(idag.skor), nyaK.has('skor'), nyTxt.get('skor')],
    [idag.vagn && (/vagn/i.test(idag.vagn) ? idag.vagn : idag.vagn + ' vagn'), nyaK.has('vagn'), nyTxt.get('vagn')],
    [idagVader && `${idagVader.regn >= 1 ? 'Regn' : 'Uppehåll'}, ${grad(idagVader.temp)}`, false],
    [idag.klass_max && `Klass ≤ ${kr(idag.klass_max)}`, nyaK.has('klass'), nyTxt.get('klass')]
  ].filter((c) => c[0]) : [];
  const resultat = idag?.resultat && (/^\d+$/.test(idag.resultat) ? idag.resultat + ':a' : idag.resultat);
  const ned = idag && !resultat ? nedrakningText(idag.start) : null;
  const omgUrl = idag && `/?date=${idag.datum}&game=${encodeURIComponent(idag.gameId)}&avd=${String(idag.avd || '').split('-').pop()}`;
  const etikett = idag ? [dagEtikett(idag.datum), klockslag(idag.start), resultat ? `kört · ${resultat}` : ned && ned.text.replace('Spelstopp ', 'spelstopp ')].filter(Boolean).join(' · ') : '';

  // Sammanfattning i en mening
  let mening = null;
  if (a) {
    const bast = forLista[0], vart = emotLista[0];
    const plusNya = forLista.filter((r) => r.nytt).length;
    const form = a.senaste.map((p) => (p === 'g' ? 'g' : p)).join('-');
    if (a.formSvag && plusNya) mening = <>Formen är svag ({form}), men <b>{plusNya === 1 ? 'en sak är ny' : `${plusNya} saker är nya`} idag</b> och har gått bra förut. Störst: <b>{bast.etikettText}</b>. <span className="df-hint">Ett möjligt trendbrott.</span></>;
    else if (bast && vart) mening = <>Mest för: <b>{bast.etikettText}</b> ({bast.stat.split(' · ')[0]}). Mest emot: <b>{vart.etikettText}</b>.</>;
    else if (bast) mening = <>Mest för: <b>{bast.etikettText}</b> ({bast.stat.split(' · ')[0]}). Inget av villkoren talar tydligt emot.</>;
    else if (vart) mening = <>Inget talar tydligt för. Mest emot: <b>{vart.etikettText}</b> ({vart.stat.split(' · ')[0]}).</>;
    else mening = <>Inget av villkoren sticker ut. Hästen har gått ungefär lika oavsett: topp 3 i {a.topp3Alla} av {a.antal}.</>;
  }
  const nFor = forLista.length, nEmot = emotLista.length, andel = nFor + nEmot ? Math.round((nFor / (nFor + nEmot)) * 100) : 50;

  return (
    <div id="forutsattningar">
      {idag && (
        <section className="df-hero">
          <div className="df-hero-rad">
            <div style={{ minWidth: 0 }}>
              <div className={'df-etikett' + (ned?.niva === 'rod' ? ' rod' : ned?.niva === 'orange' ? ' orange' : '')}>{etikett}</div>
              <Link href={omgUrl} className="df-lopp">{idag.bana} · {idag.avd}</Link>
              <div className="df-villkor">{villkor.map(([t, ny, txt], i) => <span key={i} className={'df-v' + (ny ? ' ny' : '')} title={ny ? txt : undefined}>{t}</span>)}</div>
              {villkor.some((v) => v[1]) && <div className="df-forklaring">Orange = nytt jämfört med hästens tre senaste starter. Håll muspekaren över för att se vad som gällde då.</div>}
            </div>
            <div className="df-odds">
              {idag.odds ? <b>{oddsText(idag.odds)}</b> : null}
              {idag.spelprocent != null && <div>{idag.spel} {String(Math.round(idag.spelprocent * 10) / 10).replace('.', ',')} %</div>}
              <Link href={omgUrl} className="hk-omg">Till omgången</Link>
            </div>
          </div>
          {a && (
            <div className="df-dom">
              <div className="df-matare">
                <div className="df-mtal"><span className="f">▲ {nFor} för</span><span className="e">{nEmot} emot ▼</span></div>
                <div className="df-bar"><i style={{ width: andel + '%' }} /></div>
                <div className="df-mtext">Jämfört med hästens {a.antal} starter senaste året</div>
              </div>
              <div className="df-mening">{mening}</div>
            </div>
          )}
          {!a && <div className="df-mtext" style={{ marginTop: 12 }}>För få starter i travdatabasen för att jämföra villkoren.</div>}
        </section>
      )}

      {(a || o) && (
        <>
          <div className="df-tva" style={{ marginTop: 14 }}>
            <Lista titel={idag ? '▲ TALAR FÖR' : '▲ GÅR BÄST'} klass="for" rader={idag ? forLista : o.gynnar} tom={idag ? 'Inget av villkoren talar tydligt för.' : 'Inget sticker ut.'} />
            <div className="df-kol2 mot">
              <Lista titel={idag ? '▼ TALAR EMOT' : '▼ GÅR SÄMST'} klass="mot inre" rader={idag ? emotLista : o.missgynnar} tom={idag ? 'Inget av villkoren talar tydligt emot.' : 'Inget sticker ut.'} />
              {a && (a.neutral.length > 0 || nyttNoll.length > 0) && (
                <details className="df-neutral">
                  <summary>Spelar ingen tydlig roll: {[...a.neutral.map((r) => r.etikettText.split(' · ').join(', ')), ...nyttNoll].join(', ').toLowerCase()}</summary>
                  {a.neutral.map((r) => <div key={r.k} className="df-nr"><span>{r.etikettText.split(' · ').join(', ')}</span><span>{r.stat.replace(' · samma starter', '')}</span></div>)}
                </details>
              )}
            </div>
          </div>
          <div className="df-neu">Rutorna är placeringarna när villkoret gällde, senaste först: <span className="df-p ok">1</span> topp 3, <span className="df-p gal">g</span> galopp, <span className="df-p">0</span> utanför pris.{!idag && ` ${o.antal} starter senaste året, ingen anmäld start just nu.`}</div>
        </>
      )}

      {mitten}

      {idag && medVader.some((x) => x.datum < idag.datum) && (
        <section className="card pad" style={{ marginTop: 14 }}>
          <Jamfor idag={idag} lista={medVader.filter((x) => x.datum < idag.datum)} valdFran={jamforStart} />
          <details className="df-alla">
            <summary>Visa alla siffror</summary>
            <ResultatUppdelat starter={starter} inbaddad />
          </details>
        </section>
      )}
    </div>
  );
}
