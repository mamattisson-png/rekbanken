'use client';
import { FetText } from '@/components/RikText';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Nedrakning from '@/components/Nedrakning';
import Vader from '@/components/Vader';
import { sparStatistik, MIN_SPAR, procent } from '@/lib/travstat';
import { sparaOdds, oddsHistorik, forandring } from '@/lib/oddshistorik';
import { atgLopp } from '@/lib/atglank';
import { rekarFor } from '@/lib/namn';
import { parseStartList, ratingClass, bokstav, fmtDate, fmtOdds, fmtProcent, horseKey, infoRad, skrivenText } from '@/lib/rek';
import HastInfo from '@/components/HastInfo';
import OmgangInsikter from '@/components/OmgangInsikter';
import { fyllI, fyllKommande } from '@/lib/travdata';
import { forraStarter } from '@/lib/travsok';
import { marktaSpaningar, underlag, matchar } from '@/lib/spaning';
import Bevakningar from '@/components/Bevakningar';
import RankPanel from '@/components/RankPanel';

const EXEMPEL = `V75-1
1 Kvällsbris Ås   K. Lindqvist
2 Tindra Bok   J. Holm`;

const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

// Gör om ATG-spel till samma form som en inklistrad lista
// Var ett lopp står: körd (har resultat), pågår (starttiden har passerat) eller kommande
function loppLage(l, nu) {
  if (!l) return null;
  const vinnare = l.hastar?.find((h) => h.resultat === '1');
  if (vinnare || l.hastar?.some((h) => /^\d+$/.test(h.resultat || ''))) return { lage: 'kord', vinnare };
  if (l.start && new Date(l.start).getTime() <= nu) return { lage: 'pagar' };
  return { lage: 'kommande' };
}

function fromAtg(spel) {
  return spel.lopp.map((l) => ({
    title: l.titel,
    bana: l.bana,
    start: l.start,
    avd: l.avd,
    loppNr: l.loppNr,
    startmetod: l.startmetod,
    info: [l.bana, l.loppNr && `Lopp ${l.loppNr}`, l.distans && `${l.distans} m`, l.startmetod, klock(l.start) && `Start ${klock(l.start)}`].filter(Boolean).join(' · '),
    horses: l.hastar.map((h) => ({
      ...h,
      fakta: h.info,
      info: [
        h.spar && `Spår ${h.spar}`,
        h.distans && l.distans && h.distans !== l.distans && `${h.distans} m (+${h.distans - l.distans})`,
        h.kusk
      ].filter(Boolean).join(' · '),
      oddsInfo: [h.odds && `Odds ${fmtOdds(h.odds)}`, h.spelprocent != null && `${spel.typ} ${fmtProcent(h.spelprocent)}`].filter(Boolean).join(' · ')
    }))
  }));
}

export default function Omgang() {
  const [mode, setMode] = useState('atg');
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [atgRaces, setAtgRaces] = useState(null);
  // Byt avdelning och hoppa upp till loppets början om man har scrollat förbi den
  const avdRadRef = useRef(null), listaRef = useRef(null);
  const bytAvd = (i) => {
    setSel(i);
    const el = listaRef.current;
    if (!el) return;
    const rad = avdRadRef.current?.offsetHeight || 0;
    const mal = el.getBoundingClientRect().top + window.scrollY - rad - 8;
    if (window.scrollY > mal) window.scrollTo({ top: mal, behavior: 'smooth' });
  };
  const [nu, setNu] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNu(Date.now()), 20000); return () => clearInterval(t); }, []);
  const [atgSpel, setAtgSpel] = useState(null); // spelet som det kom från ATG, för tips och sammanfattning
  const [sparStat, setSparStat] = useState(new Map()); // 'bana|startmetod' -> spår -> statistik
  const [oddsHist, setOddsHist] = useState(new Map()); // 'avd:nr' -> ögonblicksbilder av odds och spelprocent
  const [fel, setFel] = useState('');
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(true);
  const [reks, setReks] = useState({});
  const [sel, setSel] = useState(0);
  const [loading, setLoading] = useState(false);
  const [oppen, setOppen] = useState(null); // häst vars faktaruta visas
  const [rpOppen, setRpOppen] = useState(false);
  // Dag, spel och avdelning ligger i adressen, så att bakåtknappen kommer tillbaka till samma ställe
  const [redo, setRedo] = useState(false);
  const fran = useRef({ game: null, avd: null });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // En flik som stått öppen sedan en tidigare dag har kvar den dagens adress. Då visas dagens omgång i stället.
    let gammal = false;
    try {
      const v = JSON.parse(sessionStorage.getItem('senaste-omgang') || 'null');
      gammal = !!(v?.dag && v.dag !== idag() && q.get('date') && v.url?.includes('date=' + q.get('date')));
    } catch {}
    if (q.get('date') && !gammal) setDate(q.get('date'));
    fran.current = gammal ? { game: null, avd: null } : { game: q.get('game'), avd: Number(q.get('avd')) || null };
    setRedo(true);
    const saved = localStorage.getItem('startlista');
    if (saved) { setText(saved); setEditing(false); }
    if (localStorage.getItem('omgang-mode') === 'paste') setMode('paste');
  }, []);
  useEffect(() => { localStorage.setItem('omgang-mode', mode); }, [mode]);

  // Står appen öppen över midnatt: hoppa till dagens datum när den visas igen,
  // om du inte själv har valt en annan dag
  useEffect(() => {
    let startdag = idag();
    const kolla = () => {
      if (document.visibilityState !== 'visible') return;
      const nu = idag();
      if (nu === startdag) return;
      setDate((d) => (d === startdag ? (fran.current = { game: null, avd: null }, nu) : d));
      startdag = nu;
    };
    // Klick på Omgång eller loggan när du redan står på Omgång: tillbaka till idag
    const tillIdag = () => { fran.current = { game: null, avd: null }; setDate(idag()); startdag = idag(); };
    window.addEventListener('omgang-idag', tillIdag);
    document.addEventListener('visibilitychange', kolla);
    window.addEventListener('focus', kolla);
    return () => { window.removeEventListener('omgang-idag', tillIdag); document.removeEventListener('visibilitychange', kolla); window.removeEventListener('focus', kolla); };
  }, []);

  // Travdatabasen: fyll i de senaste dagarna i bakgrunden, en gång per besök
  useEffect(() => {
    try { if (sessionStorage.getItem('travdata-fylld')) return; sessionStorage.setItem('travdata-fylld', '1'); } catch {}
    fyllI({ antal: 30, paus: 300 }).then(() => fyllKommande()).catch(() => {});
  }, []);

  // Dagens spelformer
  useEffect(() => {
    if (mode !== 'atg' || !redo) return;
    setSpelLista(null); setAtgRaces(null); setSpelId(null); setFel('');
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      if (d.error) { setFel(d.error); setSpelLista([]); return; }
      setSpelLista(d.spel);
      const onskat = fran.current.game && d.spel.find((x) => x.id === fran.current.game);
      if (onskat) setSpelId(onskat.id); else if (d.spel.length) setSpelId(d.spel[0].id);
    }).catch((e) => { setFel(String(e)); setSpelLista([]); });
  }, [date, mode, redo]);

  // Valt spel
  useEffect(() => {
    if (!spelId) return;
    setAtgRaces(null); setAtgSpel(null);
    const avd = fran.current.game === spelId && fran.current.avd ? fran.current.avd - 1 : 0;
    fran.current = { game: null, avd: null };
    setSel(avd);
    fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((r) => r.json()).then((d) => {
      if (d.error) { setFel(d.error); return; }
      setAtgRaces(fromAtg(d)); setAtgSpel(d);
      // Spara fakta om hästarna så att hästkortet kan visa dem
      const fakta = d.lopp.flatMap((l) => l.hastar).filter((h) => h.info && h.name)
        .map((h) => ({ horse_kort: horseKey(h.name), namn: h.name, data: h.info, uppdaterad: new Date().toISOString() }));
      if (fakta.length) supabase.from('hastinfo').upsert(fakta).then(() => {});
    }).catch((e) => setFel(String(e)));
  }, [spelId]);

  // Spårstatistik för banorna och startmetoderna i spelet
  useEffect(() => {
    if (!atgSpel) return;
    let av = false;
    const kombos = [...new Set(atgSpel.lopp.map((l) => l.bana + '|' + l.startmetod))];
    Promise.all(kombos.map((k) => sparStatistik(...k.split('|')).then((m) => [k, m]))).then((par) => {
      if (!av) setSparStat(new Map(par.filter(([, m]) => m)));
    });
    return () => { av = true; };
  }, [atgSpel?.id]);

  // Odds och spelprocent: spara en ögonblicksbild (högst var tionde minut) och läs historiken
  useEffect(() => {
    if (!atgSpel) return;
    let av = false;
    sparaOdds(atgSpel).catch(() => {}).finally(() => oddsHistorik(atgSpel.id).then((m) => { if (!av) setOddsHist(m); }));
    return () => { av = true; };
  }, [atgSpel]);

  // Håll adressen i takt med valet (ersätter, lägger inte till nya steg i historiken)
  useEffect(() => {
    if (!redo) return;
    const url = mode === 'atg' && spelId ? `/?date=${date}&game=${encodeURIComponent(spelId)}&avd=${sel + 1}` : '/';
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, '', url);
    try { sessionStorage.setItem('senaste-omgang', JSON.stringify({ url, dag: idag() })); } catch {}
  }, [redo, mode, date, spelId, sel]);

  const lagen = useMemo(() => (atgSpel?.lopp || []).map((l) => loppLage(l, nu)), [atgSpel, nu]);
  const pagarNu = lagen.some((x) => x?.lage === 'pagar');
  // Uppdatera startlistan (strykningar, resultat) varannan minut, oftare medan ett lopp pågår
  useEffect(() => {
    if (mode !== 'atg' || !spelId) return;
    const id = setInterval(() => {
      fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((r) => r.json()).then((d) => { if (!d.error && d.lopp) { setAtgRaces(fromAtg(d)); setAtgSpel(d); } }).catch(() => {});
    }, pagarNu ? 45000 : 120000);
    return () => clearInterval(id);
  }, [mode, spelId, pagarNu]);

  const pasted = useMemo(() => parseStartList(text), [text]);
  const races = mode === 'atg' ? atgRaces || [] : editing ? [] : pasted;
  const keys = useMemo(() => [...new Set(races.flatMap((r) => r.horses.map((h) => h.key)))], [races]);

  useEffect(() => {
    if (!keys.length) return;
    setLoading(true);
    rekarFor(keys).then((by) => { setReks(by); setLoading(false); });
  }, [keys]);

  // Förra starten för varje häst, för att se kuskbyten
  const [forra, setForra] = useState(new Map());
  useEffect(() => {
    if (mode !== 'atg' || !keys.length) return setForra(new Map());
    forraStarter(keys, date).then(setForra).catch(() => setForra(new Map()));
  }, [keys, date, mode]);

  // Spaningar som är märkta på Omgång: etiketter på hästarna
  const [spEtiketter, setSpEtiketter] = useState(new Map());
  useEffect(() => {
    if (mode !== 'atg' || !keys.length) return setSpEtiketter(new Map());
    marktaSpaningar().then(async (sp) => {
      if (!sp.length) return setSpEtiketter(new Map());
      const { rader } = await underlag({ fran: date, till: date, bara: keys });
      const ut = new Map();
      for (const r of rader) for (const x of sp) if (matchar(x.villkor, r.fk)) ut.set(r.s.hast_kort, [...(ut.get(r.s.hast_kort) || []), x.namn]);
      setSpEtiketter(ut);
    }).catch(() => {});
  }, [keys, date, mode]);

  const withRek = keys.filter((k) => reks[k]?.length).length;
  const race = races[sel];

  return (
    <main style={{ maxWidth: 1340 }}>
      <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">Inför omgången</div>
          <h1>Dina rekar i loppen</h1>
        </div>
        <div className="flex omg-knappar">
          {mode === 'atg' && spelId && <Nedrakning start={(spelLista || []).find((x) => x.id === spelId)?.start || atgSpel?.lopp?.[0]?.start} />}
          {races.length > 0 && <span className="card omg-antal" style={{ padding: '10px 16px', fontSize: 14 }}><b>{withRek}</b> av {keys.length} hästar har rekar</span>}
          <Link href={spelId ? `/lordag?date=${date}&game=${encodeURIComponent(spelId)}` : '/lordag'} className="btn alt">📱 Lördagsläge</Link>
          {spelId && <Link href={`/system?date=${date}&game=${encodeURIComponent(spelId)}`} className="btn alt">Bygg system</Link>}
          <Link href="/ny" className="btn orange">+ Ny rek</Link>
        </div>
      </div>

      <div className="flex" style={{ marginTop: 20 }}>
        <button className={'chip' + (mode === 'atg' ? ' on' : '')} onClick={() => setMode('atg')}>Hämta från ATG</button>
        <button className={'chip' + (mode === 'paste' ? ' on' : '')} onClick={() => setMode('paste')}>Klistra in startlista</button>
      </div>

      {mode === 'atg' && (
        <section className="card pad" style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
          <label style={{ width: 180 }}>Dag<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <div style={{ flex: '1 1 300px' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#3d4a44', marginBottom: 6 }}>Spel</div>
            {spelLista === null && <div className="muted">Hämtar dagens spel…</div>}
            {spelLista && spelLista.length === 0 && !fel && <div className="muted">Inga spel hittades den dagen.</div>}
            <div className="flex">
              {(spelLista || []).map((s) => (
                <button key={s.id} className={'chip' + (s.id === spelId ? ' on' : '')} onClick={() => setSpelId(s.id)}>
                  {s.typ} {s.bana}{s.start ? ' ' + klock(s.start) : ''}
                </button>
              ))}
            </div>
          </div>
          {fel && <div className="msg err" style={{ width: '100%' }}>{fel}</div>}
        </section>
      )}

      {mode === 'paste' && editing && (
        <section className="card pad" style={{ marginTop: 16 }}>
          <label>Klistra in startlistan
            <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXEMPEL} />
          </label>
          <p className="muted">En rad per häst som börjar med startnumret. Rader som ”V75-1”, ”Lopp 3” eller ”Avd 2” startar ett nytt lopp.</p>
          <button className="btn" onClick={() => { localStorage.setItem('startlista', text); setSel(0); setEditing(false); }} disabled={!pasted.length}>Visa mina rekar</button>
        </section>
      )}
      {mode === 'paste' && !editing && (
        <button className="btn alt" style={{ marginTop: 16 }} onClick={() => setEditing(true)}>Ändra startlistan</button>
      )}

      {mode === 'atg' && spelId && !atgRaces && !fel && <div className="muted" style={{ marginTop: 20 }}>Hämtar startlistan…</div>}

      <div className="brickrad" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        <Bevakningar />
        {mode === 'atg' && atgSpel && <OmgangInsikter spel={atgSpel} date={date} onValjAvd={setSel} />}
      </div>

      {races.length > 0 && (
        <>
          {mode === 'atg' && lagen.length > 0 && (() => {
            const klara = lagen.filter((x) => x?.lage === 'kord').length;
            const ig = lagen.findIndex((x) => x?.lage === 'pagar');
            const nasta = lagen.findIndex((x) => x?.lage === 'kommande');
            if (ig < 0 && klara === 0) return null;
            const l = atgSpel.lopp;
            return (
              <div className={'omg-lage' + (ig >= 0 ? ' live' : klara === lagen.length ? ' klar' : '')}>
                {ig >= 0 ? <><span className="live-prick" /><b>Omgången pågår</b> · {l[ig].titel} körs nu <button className="omg-lage-knapp" onClick={() => bytAvd(ig)}>Visa loppet</button></>
                  : klara === lagen.length ? <><b>✓ Omgången är klar</b></>
                  : <><b>Mellan loppen</b>{nasta >= 0 && <> · nästa: {l[nasta].titel} {klock(l[nasta].start)}</>}</>}
                <span className="omg-lage-steg">{lagen.map((x, i) => <i key={i} className={x?.lage} title={l[i].titel} />)}</span>
                <span className="muted">{klara} av {lagen.length} klara</span>
              </div>
            );
          })()}
          <div ref={avdRadRef} className="flex avdrad avd-fast" style={{ margin: '24px 0 16px' }}>
            {races.map((r, i) => {
              const n = r.horses.filter((h) => reks[h.key]?.length).length;
              const lg = mode === 'atg' ? lagen[i] : null;
              return (
                <button key={i} className={'chip' + (i === sel ? ' on' : '') + (lg?.lage === 'pagar' ? ' chip-live' : '')} onClick={() => bytAvd(i)}>
                  {lg?.lage === 'pagar' && <span className="live-prick" />}
                  {r.title}{lg?.lage === 'kord' ? ` ✓${lg.vinnare ? ' ' + lg.vinnare.nr + ' vann' : ''}` : lg?.lage === 'pagar' ? ' · pågår' : ''}{n ? ` · ${n} med rekar` : ''}
                </button>
              );
            })}
          </div>
          {race && (
            <>
            <style>{`.rp-sida{display:block} .rp-mobil{display:none} @media (max-width: 960px){.rp-sida{display:none} .rp-mobil{display:block}}`}</style>
            {mode === 'atg' && atgSpel && (
              <div className="rp-mobil" style={{ marginBottom: 12 }}>
                <button onClick={() => setRpOppen(!rpOppen)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, background: '#16352a', color: '#fff', border: 0, borderRadius: rpOppen ? '14px 14px 0 0' : 14, padding: '12px 14px', font: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ flex: 1 }}>
                    <span style={{ display: 'block', fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a9c2b6', fontWeight: 700 }}>Din rankning</span>
                    <span style={{ display: 'block', marginTop: 3, fontSize: 15, fontWeight: 700 }}>{race.title}</span>
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{rpOppen ? 'Dölj ▲' : 'Visa och ändra ▼'}</span>
                </button>
                {rpOppen && <RankPanel spel={atgSpel} avd={sel} date={date} bana={(spelLista || []).find((x) => x.id === spelId)?.bana} mobil />}
              </div>
            )}
            <div ref={listaRef} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <section className="card" style={{ overflow: 'hidden', flex: '1 1 620px', minWidth: 0 }}>
              {race.info && <div className="row" style={{ fontWeight: 600, background: '#faf9f6', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><span>{race.title} · {race.info}</span>{race.bana && race.start && <Vader bana={race.bana} start={race.start} />}{mode === 'atg' && atgLopp(date, race.bana, race.loppNr) && <a href={atgLopp(date, race.bana, race.loppNr)} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 600 }}>Loppet på ATG ↗</a>}</div>}
              {loading && <div className="row muted">Hämtar rekar…</div>}
              {race.horses.map((h) => {
                const alla = reks[h.key] || [];
                const list = alla.filter((r) => !r.forfattare);
                const andras = alla.filter((r) => r.forfattare);
                const last = list[0];
                return (
                  <div key={h.nr + h.key} className={'row' + (last || andras.length ? '' : ' none')} style={h.struken ? { opacity: 0.45, textDecoration: 'line-through' } : undefined}>
                    <div className="nr">{h.nr}</div>
                    <div style={{ width: 230, flex: 'none' }}>
                      <Link href={'/hast/' + encodeURIComponent(h.name)} style={{ fontWeight: 600, fontSize: 16, textDecoration: 'none' }}>{h.name}</Link>
                      {h.info && <div className="muted" style={{ fontSize: 13 }}>{h.info}</div>}
                      {h.oddsInfo && <div style={{ fontSize: 13, fontWeight: 700, color: '#8a3b0a' }}>{h.oddsInfo}</div>}
                      {(() => {
                        const sp = h.spar && sparStat.get(race.bana + '|' + race.startmetod)?.get(h.spar);
                        return sp && sp.starter >= MIN_SPAR && !h.struken
                          ? <div style={{ fontSize: 12, color: '#5b6b63' }} title={`${sp.segrar} segrar på ${sp.starter} starter från spår ${h.spar} på ${race.bana} med ${String(race.startmetod).toLowerCase()}start senaste året`}>Spår {h.spar} vinner {procent(sp.segrar, sp.starter)} % här</div>
                          : null;
                      })()}
                      {(() => {
                        const f = !h.struken && forandring(oddsHist.get(race.avd + ':' + h.nr), h.odds, h.spelprocent, race.start);
                        if (!f) return null;
                        const delar = [f.odds && `odds ${fmtOdds(f.odds.fran)} → ${fmtOdds(f.odds.nu)}`, f.procent && `${atgSpel?.typ || ''} ${fmtProcent(f.procent.fran)} → ${fmtProcent(f.procent.nu)}`].filter(Boolean);
                        return <div style={{ fontSize: 12, fontWeight: 700, color: f.in ? '#14532d' : '#8b1d1d' }} title={'Jämfört med ' + klock(f.sedan)}>{f.in ? '▲ Pengar in' : '▼ Pengar ut'} sedan {klock(f.sedan)}: {delar.join(' · ')}</div>;
                      })()}
                      {(spEtiketter.get(h.key) || []).map((n) => (
                        <div key={n} style={{ fontSize: 12, fontWeight: 700, color: '#fff', background: '#16352a', borderRadius: 6, padding: '2px 7px', display: 'inline-block', marginTop: 3, marginRight: 4 }}>⚡ {n}</div>
                      ))}
                      {h.kusk && forra.get(h.key)?.kusk && forra.get(h.key).kusk !== h.kusk && !h.struken && (
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#8a3b0a', background: '#fde7d3', borderRadius: 6, padding: '2px 7px', display: 'inline-block', marginTop: 3 }} title={`Förra starten ${forra.get(h.key).datum} på ${forra.get(h.key).bana}`}>⇄ Ny kusk (förut {forra.get(h.key).kusk})</div>
                      )}
                      {h.fakta && (
                        <button onClick={() => setOppen(oppen === h.key ? null : h.key)}
                          style={{ background: 'none', border: 0, padding: '4px 0', color: '#16352a', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 13 }}>
                          {oppen === h.key ? 'Dölj fakta' : 'Fakta om hästen'}
                        </button>
                      )}
                      {h.struken && <div style={{ fontSize: 13, color: '#8b1d1d' }}>Struken</div>}
                      {h.resultat && !h.struken && <div style={{ fontSize: 13, fontWeight: 700, color: '#14532d' }}>Resultat: {h.resultat}</div>}
                    </div>
                    <div style={{ flex: '1 1 380px', minWidth: 0 }}>
                      {oppen === h.key && h.fakta && (
                        <div style={{ background: '#faf9f6', border: '1px solid #ebe8df', borderRadius: 10, padding: '10px 14px', marginBottom: 10 }}>
                          <HastInfo info={h.fakta} kompakt />
                        </div>
                      )}
                      {last ? (
                        <>
                          <div className="flex" style={{ marginBottom: 6 }}>
                            {last.rating && <span className={ratingClass(last.rating)}>{bokstav(last.rating)}</span>}
                            {last.rank && <span className="tag" style={{ background: '#16352a', color: '#fff' }}>Rank {last.rank}</span>}
                            <span className="muted" style={{ fontSize: 13 }}>
                              {list.length} {list.length === 1 ? 'rek' : 'rekar'} · senast lopp {fmtDate(last.race_date)}{last.track ? ' · ' + last.track : ''}{skrivenText(last) ? ' · ' + skrivenText(last) : ''}
                            </span>
                            {list.some((r) => r.annanStavning) && <span style={{ fontSize: 12, color: '#8a3b0a' }}>(även stavat ”{list.find((r) => r.annanStavning).horse}”)</span>}
                          </div>
                          {last.comment?.trim() && <div style={{ lineHeight: 1.45 }}>”<FetText text={last.comment} />”</div>}
                          {list.length > 1 && <Link href={'/hast/' + encodeURIComponent(h.name)} style={{ fontSize: 14 }}>Visa alla {list.length} rekar →</Link>}
                        </>
                      ) : (
                        <div className="muted">{andras.length ? 'Inga egna rekar' : 'Inga rekar om hästen ännu'}</div>
                      )}
                      {andras.length > 0 && (
                        <div className="annan" style={{ marginTop: 8, padding: '8px 12px', borderRadius: 8 }}>
                          <span className="fran">Från {andras[0].forfattare}</span>
                          <span className="muted" style={{ fontSize: 13, marginLeft: 8 }}>{fmtDate(andras[0].race_date)}{skrivenText(andras[0]) ? ' · ' + skrivenText(andras[0]) : ''}{andras.length > 1 ? ` · ${andras.length} rekar från andra` : ''}</span>
                          {andras[0].comment?.trim() && <div style={{ fontSize: 14, marginTop: 4 }}>”<FetText text={andras[0].comment} />”</div>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
            {mode === 'atg' && atgSpel && <div className="rp-sida" style={{ flex: '0 0 420px', alignSelf: 'stretch' }}><RankPanel spel={atgSpel} avd={sel} date={date} bana={(spelLista || []).find((x) => x.id === spelId)?.bana} /></div>}
            </div>
            </>
          )}
        </>
      )}
    </main>
  );
}
