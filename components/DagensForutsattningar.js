'use client';
import { useEffect, useMemo, useState } from 'react';
import { analysera, oversikt, jamforLopp, placering, skorText } from '@/lib/forutsattningar';
import { underlagText } from '@/lib/travstat';
import { ResultatUppdelat } from '@/components/HastStatistik';
import Link from 'next/link';
import { nedrakningText } from '@/components/Nedrakning';
import { bedom, hamtaILoppet, ordning } from '@/lib/bedomning';
import { horseKey } from '@/lib/rek';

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

const CHEV = <svg className="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" /></svg>;
export function Brickor({ lista, max = 8 }) {
  if (!lista?.length) return null;
  return <span className="hk2-br">{lista.slice(0, max).map((p, i) => <span key={i} className={p === 'g' || p === 'd' ? 'x' : typeof p === 'number' && p >= 1 && p <= 3 ? 'g' : ''}>{p === 0 ? '0' : p}</span>)}</span>;
}
// Liten i-knapp: på datorn visas texten när man pekar, på mobilen när man trycker
function Info({ t }) {
  const [vis, setVis] = useState(false);
  return (
    <span className="hk2-info-w">
      <button type="button" className="hk2-info" title={t} aria-label="Förklaring" aria-expanded={vis} onClick={() => setVis((x) => !x)}>i</button>
      {vis && <span className="hk2-info-text" role="note" onClick={() => setVis(false)}>{t}</span>}
    </span>
  );
}

// Dagens lopp mot hästens facit: en rad per villkor med vad som gäller idag och hur det har gått förut
function facitRader(a, idag, idagVader) {
  const r = new Map((a?.rader || []).map((x) => [x.k, x]));
  const pil = (...ks) => {
    const d = ks.map((k) => r.get(k)?.dom).filter(Boolean);
    return d.includes('gynnar') && !d.includes('missgynnar') ? 'p' : d.includes('missgynnar') ? 'm' : 'n';
  };
  const stat = (k) => { const x = r.get(k); return x ? x.stat.replace(' · samma starter', '') : null; };
  const chips = (...ks) => { for (const k of ks) { const x = r.get(k); if (x?.chips?.length) return x.chips; } return null; };
  const fa = (...ks) => ks.some((k) => /för få starter/.test(r.get(k)?.stat || '')) ? 'få starter' : null;
  const ny = (...ks) => ks.some((k) => r.get(k)?.ny);
  const ut = [];
  if (idag.startmetod) ut.push({ n: 'Start', idag: `${idag.startmetod}start${idag.spar ? ', spår ' + idag.spar : ''}${idag.tillagg ? ` · +${idag.tillagg} m` : ''}`, fac: stat('spar') || stat('metod'), br: chips('spar', 'metod'), note: fa('spar', 'metod'), sm: r.get('spar') ? r.get('spar').v.toLowerCase() : null, pil: pil('spar', 'metod', 'tillagg'), tag: ny('metod', 'spar', 'tillagg') && 'ny' });
  if (idag.distans) ut.push({ n: 'Distans', idag: `${idag.distans.toLocaleString('sv-SE')} m`, fac: stat('dist'), br: chips('dist'), note: fa('dist'), sm: r.get('dist')?.v.toLowerCase(), pil: pil('dist'), tag: ny('dist') && 'ny' });
  if (idag.klass_max) ut.push({ n: 'Klass', idag: `upp till ${kr(idag.klass_max)}`, br: a?.klass?.chips?.length ? a.klass.chips : null, note: a?.klass && !a.klass.chips?.length ? (a.klass.rubrik === 'Upp i klass' ? 'har inte startat så högt förut' : 'har inte startat så lågt förut') : !a?.klass ? 'samma klass som senast' : null, fac: a?.klass ? a.klass.text.replace(/^Idag upp till [^.]+\. /, '') : 'samma som senast', pil: a?.klass ? (a.klass.riktning === 'plus' ? 'p' : a.klass.riktning === 'minus' ? 'm' : 'n') : 'n', tag: a?.klass && (a.klass.rubrik === 'Upp i klass' ? 'upp' : 'ner') });
  if (idag.kusk) ut.push({ n: 'Kusk', idag: idag.kusk, fac: r.get('kusk')?.med.length ? stat('kusk') : 'första gången', br: chips('kusk'), note: r.get('kusk')?.med.length ? fa('kusk') : 'första gången', sm: r.get('kusk')?.ny && r.get('kusk')?.senast ? `${r.get('kusk').senast} senast` : null, pil: pil('kusk'), tag: ny('kusk') && 'ny' });
  if (idag.bana) ut.push({ n: 'Bana', idag: idag.bana, fac: r.get('bana')?.med.length ? stat('bana') : 'har inte startat här', br: chips('bana'), note: r.get('bana')?.med.length ? fa('bana') : 'har inte startat här', pil: pil('bana') });
  const utr = [skorText(idag.skor), idag.vagn && (/vagn/i.test(idag.vagn) ? idag.vagn : idag.vagn + ' vagn')].filter(Boolean);
  if (utr.length) ut.push({ n: 'Utrustning', idag: utr.join(' · '), fac: [stat('skor'), stat('vagn')].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join(' · ') || null, br: chips('skor', 'vagn'), note: fa('skor', 'vagn'), pil: pil('skor', 'vagn'), tag: ny('skor', 'vagn') && 'ny' });
  if (underlagText(idag.underlag)) ut.push({ n: 'Underlag', idag: underlagText(idag.underlag), fac: stat('underlag'), br: chips('underlag'), note: fa('underlag'), pil: pil('underlag'), tag: ny('underlag') && 'ny' });
  if (idagVader) ut.push({ n: 'Väder', idag: `${idagVader.regn >= 1 ? 'Regn' : 'Uppehåll'}, ${grad(idagVader.temp)}`, fac: stat('regn'), br: chips('regn'), note: fa('regn') || (r.get('regn') && !r.get('regn').med.length ? 'har inte startat så förut' : null), pil: pil('regn', 'kyla') });
  return ut;
}

export default function DagensForutsattningar({ starter, nasta, jamfor, mitten, rekar, reks, namn }) {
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
  const b = useMemo(() => {
    if (!a || !idag) return null;
    const fri = bedom({ a, idag, namn });
    // Samma läge som på Omgång, där hästen jämförts med de andra i loppet
    const l = hamtaILoppet(horseKey(namn || ''), idag.datum);
    return l ? { ...fri, ...l } : fri;
  }, [a, idag, namn]);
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
    [idag.spar && `Spår ${idag.spar}${idag.sparLottat ? ` (flyttat in från ${idag.sparLottat})` : ''}${idag.tillagg ? ` · +${idag.tillagg} m` : ''}`, nyaK.has('spar') || nyaK.has('tillagg'), nyTxt.get('spar') || nyTxt.get('tillagg')],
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
        <section className="hk2-hero">
          <div className="hk2-huvud">
            <div style={{ minWidth: 0 }}>
              <div className={'hk2-etikett' + (ned?.niva === 'rod' ? ' rod' : ned?.niva === 'orange' ? ' orange' : '')}>{etikett}</div>
              <h2 className="hk2-lopp">{idag.bana} · {idag.avd}{idag.distans ? ` · ${idag.distans.toLocaleString('sv-SE')} m ${String(idag.startmetod || '').toLowerCase()}` : ''}</h2>
            </div>
            <div className="hk2-odds">
              {idag.odds ? <b>{oddsText(idag.odds)}</b> : null}
              {idag.spelprocent != null && <div>{idag.spel} {String(Math.round(idag.spelprocent * 10) / 10).replace('.', ',')} %</div>}
              <Link href={omgUrl} className="hk2-pill">Till omgången{CHEV}</Link>
            </div>
          </div>
          {b ? (
            <div className="hk2-bed">
              <div>
                <div className="hk2-ord-etikett">Bedömning<Info t="En modell tränad på tusentals körda lopp räknar fram hästens vinstchans från oddset, strecket, spåret, formen, km-tider, skor, ålder, tillägg och prispengar. Dina egna rekar räknas inte in. Ingen garanti, men samma regler för alla hästar." /></div>
                <div className="hk2-ord">{b.ord}</div>
                {b.vardespel && <div className={'hk2-skrall' + (b.tidigt ? ' tidigt' : '')} title={b.tidigt ? 'Tidigt odds: mer än en timme kvar till start, och oddset brukar ändras mycket' : 'Analysens chans är minst 30 % större än oddset säger'}>{b.tidigt ? 'Värdespel · tidigt odds' : 'Värdespel'}</div>}
                {b.plats && b.antal >= 3 && <div className={'hk2-topp' + (b.plats <= 3 ? ' m' + b.plats : '')}>{b.plats <= 3 && <i className={'medalj m' + b.plats}>{b.plats}</i>}{b.plats === 1 ? `Statistisk vinnare av ${b.antal} i loppet` : `Statistisk ${ordning(b.plats)} av ${b.antal} i loppet`}</div>}
                <div className="hk2-skala">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= b.niva ? 'p' : ''} />)}</div>
                <div className="hk2-skala-t"><span>liten chans</span><span>stor chans</span></div>
                {b.chans != null ? (
                  <div className="hk2-varde">Vinstchans enligt analysen: <b>{Math.round(b.chans * 100)} %</b>.{b.odds > 1 && <> Oddset {oddsText(b.odds)} motsvarar {Math.round(100 / b.odds)} %.</>} {b.vardespel ? <>Analysen tror mer på hästen än spelarna: <b>värdespel</b>.{b.tidigt && <> Oddset är tidigt och brukar ändras mycket fram till start, så kolla igen närmare loppet.</>}</> : ''}
                  {(() => {
                    // Jämför chansen med V-procenten: den styr utdelningen i V-spelen
                    const v = Number(idag.spelprocent); const c = b.chans * 100;
                    if (!v || c < 5) return null;
                    const pct = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
                    if (c >= 1.5 * v) return <div style={{ marginTop: 6 }}>I {idag.spel} spelas hästen på {pct(v)} %, klart lägre än analysens {Math.round(c)} %. Vinner den blir utdelningen högre än chansen motiverar.</div>;
                    if (v >= 1.5 * c) return <div style={{ marginTop: 6 }}>I {idag.spel} spelas hästen på {pct(v)} %, klart mer än analysens {Math.round(c)} %. Den ger lite tillbaka i systemet.</div>;
                    return null;
                  })()}
                  </div>
                ) : b.spelprocent != null && (
                  <div className="hk2-varde">Spelarna: <b>{String(Math.round(b.spelprocent * 10) / 10).replace('.', ',')} %</b> på {b.spel}{b.odds ? ` och odds ${oddsText(b.odds)}` : ''}.</div>
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                {b.nyckel ? (
                  <div className="hk2-nyckel">
                    <div><span>Starter senaste året</span><b>{b.nyckel.starter}</b></div>
                    <div><span>Topp 3</span><b>{b.nyckel.topp3}{b.nyckel.starter ? <i> ({Math.round((b.nyckel.topp3 / b.nyckel.starter) * 100)} %)</i> : null}</b></div>
                    <div><span>Segrar</span><b>{b.nyckel.segrar}</b></div>
                    {b.nyckel.senast.length > 0 && <div><span>Senaste tre, nyast först</span><b>{b.nyckel.senast.join(' · ')}</b></div>}
                  </div>
                ) : <p className="hk2-text">{b.text}</p>}
                {b.skal?.rader?.length > 0 && <Varfor skal={b.skal} chans={b.chans} />}
                {!(b.skal?.rader?.length > 0) && (b.forL.length > 0 || b.emotL.length > 0) && (
                  <div className="hk2-skal">
                    <div><div className="hk2-sl f">Talar för</div>{b.forL.length ? b.forL.map((x, i) => <p key={i}><b>{x.t}</b><span className="hk2-d">{x.d}</span>{x.br?.length ? <Brickor lista={x.br} max={6} /> : null}</p>) : <p>Inget tydligt</p>}</div>
                    <div><div className="hk2-sl e">Talar emot</div>{b.emotL.length ? b.emotL.map((x, i) => <p key={i}><b>{x.t}</b><span className="hk2-d">{x.d}</span>{x.br?.length ? <Brickor lista={x.br} max={6} /> : null}</p>) : <p>Inget tydligt</p>}</div>
                  </div>
                )}
                {b.galopp && <div className={'galopp-rad' + (b.galopp.andrat ? ' andrat' : '')}><b>{b.galopp.t}</b><span>{b.galopp.d}</span>{namn && <a className="galopp-sok" href={'https://www.google.com/search?q=' + encodeURIComponent('"' + namn + '" intervju')} target="_blank" rel="noopener noreferrer">Sök intervju ↗</a>}</div>}
                {b.neutral.length > 0 && <div className="hk2-neu">Spelar ingen tydlig roll: {b.neutral.join(', ')}.</div>}
              </div>
            </div>
          ) : <div className="hk2-neu" style={{ marginTop: 14 }}>För få starter i travdatabasen för att göra en bedömning.</div>}
        </section>
      )}

      {rekar}

      {!idag && o && (
        <>
          <div className="df-tva" style={{ marginTop: 14 }}>
            <Lista titel="▲ GÅR BÄST" klass="for" rader={o.gynnar} tom="Inget sticker ut." />
            <div className="df-kol2 mot"><Lista titel="▼ GÅR SÄMST" klass="mot inre" rader={o.missgynnar} tom="Inget sticker ut." /></div>
          </div>
          <div className="df-neu">Rutorna är placeringarna när villkoret gällde, senaste först. {o.antal} starter senaste året, ingen anmäld start just nu.</div>
        </>
      )}

      {mitten}

      {idag && a && (
        <section className="card pad hk2-facit">
          <div className="hk2-kh"><h3>Dagens lopp mot hästens facit</h3><span>{a.antal} starter senaste året<Info t="Brickorna är hästens placeringar när villkoret gällde, senaste först: grön = topp 3, röd = galopp. ▲ brukar gå bättre så · ▼ brukar gå sämre så · – ingen tydlig skillnad. Peka på en rad för siffrorna. Orange = nytt idag." /></span></div>
          <div className="hk2-tab">
            <div className="h">Villkor</div><div className="h">Idag</div><div className="h">Så har det gått</div><div className="h" />
            {facitRader(a, idag, idagVader).map((r) => (
              <div key={r.n} className="hk2-tr">
                <div className="v">{r.n}</div>
                <div className="idag">{r.idag}{r.tag && <em>{r.tag}</em>}</div>
                <div className="fac" title={r.fac ? `${r.sm ? r.sm.charAt(0).toUpperCase() + r.sm.slice(1) + ': ' : ''}${r.fac}` : undefined}>{r.br ? <Brickor lista={r.br} /> : null}{r.note ? <span className="svag">{r.note}</span> : !r.br && <span className="svag">inget att jämföra med</span>}</div>
                <div className={'pil ' + r.pil}>{r.pil === 'p' ? '▲' : r.pil === 'm' ? '▼' : '–'}</div>
              </div>
            ))}
          </div>
        </section>
      )}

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

// Varför analysen skiljer sig från oddset: de faktorer som flyttar chansen mest, med hur mycket
function Varfor({ skal, chans }) {
  const upp = skal.rader.filter((r) => r.f > 1), ner = skal.rader.filter((r) => r.f < 1);
  const namn = (l) => l.slice(0, 2).map((r) => r.t.toLowerCase()).join(' och ');
  const diff = chans != null ? chans - skal.oddsChans : 0;
  const sammanfattning = chans == null ? null
    : Math.abs(diff) < 0.01 ? <>Analysen och oddset är överens, ungefär <b>{Math.round(chans * 100)} %</b>.{upp.length && ner.length ? <> Det som talar för ({namn(upp)}) väger upp det som talar emot ({namn(ner)}).</> : null}</>
    : diff > 0 ? <>Analysen ger <b>{Math.round(chans * 100)} %</b> mot oddsets {Math.round(skal.oddsChans * 100)} %. Mest beror det på {namn(upp.length ? upp : skal.rader)}.</>
    : <>Analysen ger <b>{Math.round(chans * 100)} %</b> mot oddsets {Math.round(skal.oddsChans * 100)} %. Mest drar {namn(ner.length ? ner : skal.rader)} ner.</>;
  return (
    <div className="vf">
      <div className="vf-h">Därför skiljer sig analysen från oddset</div>
      {sammanfattning && <p className="vf-sum">{sammanfattning}</p>}
      {skal.rader.map((r) => (
        <div key={r.g} className={'vf-rad ' + (r.f > 1 ? 'upp' : 'ner')}>
          <span className="vf-f" title={`Chansen ${r.f > 1 ? 'ökar' : 'minskar'} med ${Math.round(Math.abs(r.f - 1) * 100)} % jämfört med snittet i loppet`}>{r.f > 1 ? '▲' : '▼'} {Math.round(Math.abs(r.f - 1) * 100)} %</span>
          <span className="vf-t"><b>{r.t}</b><span>{r.d}</span></span>
        </div>
      ))}
    </div>
  );
}
