'use client';
import { FetText } from '@/components/RikText';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import LageVaxlare from '@/components/LageVaxlare';
import SkrivRekar from '@/components/SkrivRekar';
import { supabase } from '@/lib/supabase';
import Nedrakning from '@/components/Nedrakning';
import Vader from '@/components/Vader';
import { sparStatistik, MIN_SPAR, procent, underlagText } from '@/lib/travstat';
import { sparaOdds, oddsHistorik, forandring } from '@/lib/oddshistorik';
import { atgLopp } from '@/lib/atglank';
import { rekarFor } from '@/lib/namn';
import Experter from '@/components/Experter';
import Speltrend from '@/components/Speltrend';
import { experterFor } from '@/lib/experter';
import { parseStartList, ratingClass, bokstav, fmtDate, fmtOdds, fmtProcent, horseKey, infoRad, skrivenText } from '@/lib/rek';
import HastInfo from '@/components/HastInfo';
import OmgangInsikter from '@/components/OmgangInsikter';
import { fyllI, fyllKommande } from '@/lib/travdata';
import { forraStarter } from '@/lib/travsok';
import { marktaSpaningar, underlag, matchar } from '@/lib/spaning';
import Bevakningar from '@/components/Bevakningar';
import RankPanel from '@/components/RankPanel';
import SnabbRek from '@/components/SnabbRek';
import { bevakade, bevaka, slutaBevaka } from '@/lib/bevakning';
import { bedomOmgang, sparaBedomningar } from '@/lib/bedomningLogg';
import { Brickor } from '@/components/DagensForutsattningar';
import { LAGEN, ordning } from '@/lib/bedomning';
import { sparaTipsIBakgrunden } from '@/lib/tipsLogg';
import { useSvep } from '@/lib/useSvep';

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
    distans: l.distans,
    startmetod: l.startmetod,
    info: [l.bana, l.loppNr && `Lopp ${l.loppNr}`, l.distans && `${l.distans} m`, l.startmetod, klock(l.start) && `Start ${klock(l.start)}`].filter(Boolean).join(' · '),
    horses: l.hastar.map((h) => ({
      ...h,
      fakta: h.info,
      info: [
        h.spar && `Spår ${h.spar}${h.sparLottat ? ` (flyttat in från ${h.sparLottat})` : ''}`,
        h.distans && l.distans && h.distans !== l.distans && `${h.distans} m (+${h.distans - l.distans})`,
        h.kusk
      ].filter(Boolean).join(' · '),
      oddsInfo: [h.odds && `Odds ${fmtOdds(h.odds)}`, h.spelprocent != null && `${spel.typ} ${fmtProcent(h.spelprocent)}`].filter(Boolean).join(' · ')
    }))
  }));
}

// Dagväljaren: flytta ett datum, och rubriker som Idag / Imorgon / Lördag
function flyttaDag(d, n) { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); }
function idagStr() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }); }
function dagRubrik(d) {
  const skillnad = Math.round((new Date(d + 'T12:00:00') - new Date(idagStr() + 'T12:00:00')) / 864e5);
  if (skillnad === 0) return 'Idag'; if (skillnad === 1) return 'Imorgon'; if (skillnad === -1) return 'Igår';
  const v = new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'long' }); return v.charAt(0).toUpperCase() + v.slice(1);
}
function datumRad(d) {
  const x = new Date(d + 'T12:00:00');
  const s = x.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });
  return x.getFullYear() !== new Date().getFullYear() ? s + ' ' + x.getFullYear() : s;
}

export default function Omgang() {
  const [mode, setMode] = useState('atg');
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [atgRaces, setAtgRaces] = useState(null);
  // Byt avdelning och hoppa upp till loppets början om man har scrollat förbi den
  const avdRadRef = useRef(null), listaRef = useRef(null), svepRef = useRef(null);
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
  const [helaRek, setHelaRek] = useState(null);
  const [utfalld, setUtfalld] = useState(null); // hästrad som är utfälld
  const [notisHast, setNotisHast] = useState([]); // hästar från en notis: markeras, och den första fälls ut
  const [skriverFor, setSkriverFor] = useState(null);
  // Grupp (A, B, C) per häst, som rankningspanelen berättar
  const [rankLage, setRankLage] = useState({ grupper: {}, last: false });
  useEffect(() => {
    const ta = (e) => setRankLage({ grupper: e.detail?.grupper || {}, last: !!e.detail?.last });
    window.addEventListener('rank-lage', ta);
    return () => window.removeEventListener('rank-lage', ta);
  }, []);
  // Appens bedömning av varje häst: sparas före start (för facit på Uppföljning) och ger skrällarm
  useEffect(() => { sparaTipsIBakgrunden(); }, []);
  const [bedMap, setBedMap] = useState({});
  const [experter, setExperter] = useState({});
  // Från en notis: fäll ut den första hästen och scrolla dit när avdelningen visas
  useEffect(() => {
    if (!notisHast.length || !atgSpel?.lopp) return;
    const avdNr = fran.current.avd || Number(new URLSearchParams(window.location.search).get('avd'));
    const l = atgSpel.lopp.find((x) => x.avd === avdNr);
    const h = l?.hastar.find((x) => x.nr === notisHast[0]);
    if (!h) return;
    setUtfalld(h.key);
    const t = setTimeout(() => document.getElementById('hrad-' + h.nr)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 600);
    return () => clearTimeout(t);
  }, [notisHast, atgSpel]);
  useEffect(() => {
    setExperter({});
    if (!atgSpel?.lopp || !date) return;
    let av = false;
    experterFor(date, atgSpel.lopp).then((m) => { if (!av) setExperter(m); }).catch(() => {});
    return () => { av = true; };
  }, [atgSpel, date]);
  useEffect(() => {
    if (mode !== 'atg' || !atgSpel?.lopp) return;
    let av = false;
    // Väntar tills rekar och rankning har laddats, så bedömningen inte gör sidan långsam
    const t = setTimeout(() => {
      bedomOmgang(atgSpel, date).then((m) => { if (av) return; setBedMap(m); sparaBedomningar(atgSpel, date, m).catch(() => {}); }).catch(() => {});
    }, Object.keys(bedMap).length ? 0 : 2500);
    return () => { av = true; clearTimeout(t); };
  }, [mode, atgSpel, date]);
  // Bevakade hästar, för stjärnan på varje häst
  const [bevakadeSet, setBevakadeSet] = useState(new Set());
  useEffect(() => { bevakade().then((r) => setBevakadeSet(new Set((r.lista || []).map((x) => x.hast_kort)))).catch(() => {}); }, []);
  async function vaxlaBevaka(h) {
    const pa = !bevakadeSet.has(h.key);
    setBevakadeSet((x) => { const n = new Set(x); pa ? n.add(h.key) : n.delete(h.key); return n; });
    const { error } = pa ? await bevaka(h.key, h.name) : await slutaBevaka(h.key);
    if (error) setBevakadeSet((x) => { const n = new Set(x); pa ? n.delete(h.key) : n.add(h.key); return n; });
  }
  const [sel, setSel] = useState(0);
  const [loading, setLoading] = useState(false);
  const [oppen, setOppen] = useState(null); // häst vars faktaruta visas
  const [rpOppen, setRpOppen] = useState(false);
  const [lage, setLage] = useState('titta'); // titta | skriv
  const [loppInfo, setLoppInfo] = useState(false); // propositionen utfälld under loppraden
  const [rekVersion, setRekVersion] = useState(0); // hämta rekarna igen när man kommer tillbaka från skrivläget
  useEffect(() => { const f = () => setLage('skriv'); window.addEventListener('omgang-skriv', f); return () => window.removeEventListener('omgang-skriv', f); }, []);
  // Dag, spel och avdelning ligger i adressen, så att bakåtknappen kommer tillbaka till samma ställe
  const [redo, setRedo] = useState(false);
  const fran = useRef({ game: null, avd: null });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('lage') === 'skriv') setLage('skriv');
    // En flik som stått öppen sedan en tidigare dag har kvar den dagens adress. Då visas dagens omgång i stället.
    let gammal = false;
    try {
      const v = JSON.parse(sessionStorage.getItem('senaste-omgang') || 'null');
      gammal = !!(v?.dag && v.dag !== idag() && q.get('date') && v.url?.includes('date=' + q.get('date')));
    } catch {}
    if (q.get('date') && !gammal) setDate(q.get('date'));
    fran.current = gammal ? { game: null, avd: null } : { game: q.get('game'), avd: Number(q.get('avd')) || null };
    if (!gammal && q.get('hast')) setNotisHast(q.get('hast').split(',').map(Number).filter(Boolean));
    setRedo(true);
    const saved = localStorage.getItem('startlista');
    if (saved) { setText(saved); setEditing(false); }
    // Klistra in-läget minns bara under besöket: Omgång öppnar annars alltid med ATG
    try { localStorage.removeItem('omgang-mode'); if (sessionStorage.getItem('omgang-mode') === 'paste') setMode('paste'); } catch (e) {}
  }, []);
  useEffect(() => { try { sessionStorage.setItem('omgang-mode', mode); } catch (e) {} }, [mode]);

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
    const tillIdag = () => { fran.current = { game: null, avd: null }; setMode('atg'); setDate(idag()); startdag = idag(); };
    window.addEventListener('omgang-idag', tillIdag);
    document.addEventListener('visibilitychange', kolla);
    window.addEventListener('focus', kolla);
    return () => { window.removeEventListener('omgang-idag', tillIdag); document.removeEventListener('visibilitychange', kolla); window.removeEventListener('focus', kolla); };
  }, []);

  // Travdatabasen: fyll i de senaste dagarna i bakgrunden, en gång per besök
  useEffect(() => {
    // Fyller i travdatabasen högst en gång per dag och enhet (den körde förut varje gång appen öppnades, med över 100 frågor)
    try { const d = idag(); if (localStorage.getItem('travdata-fylld') === d || sessionStorage.getItem('travdata-fylld')) return; localStorage.setItem('travdata-fylld', d); sessionStorage.setItem('travdata-fylld', '1'); } catch {}
    fyllI({ antal: 30, paus: 300 }).then(() => fyllKommande()).catch(() => {});
  }, []);

  // Dagens spelformer
  useEffect(() => {
    if (mode !== 'atg' || !redo) return;
    setSpelLista(null); setAtgRaces(null); setFel('');
    // Finns spelet redan i adressen hämtas det direkt, parallellt med dagens spellista
    if (fran.current.game && fran.current.game.includes(date)) setSpelId(fran.current.game); else setSpelId(null);
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      if (d.error) { setFel(d.error); setSpelLista([]); return; }
      setSpelLista(d.spel);
      const onskat = fran.current.game && d.spel.find((x) => x.id === fran.current.game);
      setSpelId((prev) => (prev && d.spel.some((x) => x.id === prev) ? prev : onskat ? onskat.id : d.spel[0]?.id || null));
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
    const url = mode === 'atg' && spelId ? `/?date=${date}&game=${encodeURIComponent(spelId)}&avd=${sel + 1}${lage === 'skriv' ? '&lage=skriv' : ''}` : '/';
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, '', url);
    try { sessionStorage.setItem('senaste-omgang', JSON.stringify({ url, dag: idag() })); } catch {}
  }, [redo, mode, date, spelId, sel, lage]);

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
  }, [keys, rekVersion]);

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
  const [visaKlara, setVisaKlara] = useState(false);
  const [visaStrukna, setVisaStrukna] = useState(false);
  useEffect(() => { setVisaKlara(false); }, [date]);
  const race = races[sel];

  // Dra åt vänster eller höger på loppkortet för att byta avdelning
  useSvep(svepRef, { vanster: () => races?.length && sel < races.length - 1 && bytAvd(sel + 1), hoger: () => sel > 0 && bytAvd(sel - 1) });
  return (
    <main style={{ maxWidth: 1340 }}>
      {/* Dag högst upp: pilar och snabbval, kalendern för andra datum */}
      <div className="omg-topp">
        <div className="dag-val">
          <button type="button" className="dag-pil" aria-label="Föregående dag" onClick={() => setDate(flyttaDag(date, -1))}>‹</button>
          <div className="dag-namn">
            <h1>{dagRubrik(date)}</h1>
            <span className="muted">{datumRad(date)}</span>
          </div>
          <button type="button" className="dag-pil" aria-label="Nästa dag" onClick={() => setDate(flyttaDag(date, 1))}>›</button>
          {/* Kalender: öppnar datumväljaren direkt */}
          <label className="dag-pil dag-kal" aria-label="Välj datum" title="Välj datum">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /></svg>
            <input type="date" value={date} onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} />
          </label>
        </div>
        <div className="flex omg-knappar">
          {spelId && <Link href={`/system?date=${date}&game=${encodeURIComponent(spelId)}`} className="btn alt">Bygg system</Link>}
          <details className="omg-mer">
            <summary className="btn alt" aria-label="Fler val">⋯</summary>
            <div className="omg-mer-meny">
              {date !== idagStr() && <button type="button" className="omg-mer-rad" onClick={(e) => { setDate(idagStr()); e.currentTarget.closest('details')?.removeAttribute('open'); }}>↺ Till idag</button>}
              <Link className="omg-mer-rad" href={spelId ? `/lordag?date=${date}&game=${encodeURIComponent(spelId)}` : '/lordag'}>📱 Lördagsläge</Link>
            </div>
          </details>
        </div>
      </div>

      {mode === 'atg' && (
        <section className="spel-rad">
          {spelLista === null && <div className="muted">Hämtar dagens spel…</div>}
          {spelLista && spelLista.length === 0 && !fel && <div className="muted">Inga spel den här dagen.</div>}
          {(() => {
            const n = (spelLista || []).filter((s) => s.status === 'results' && s.id !== spelId).length;
            return n > 1 && !visaKlara ? <button type="button" className="spel-kort spel-klara" onClick={() => setVisaKlara(true)}>{n} klara ›</button> : null;
          })()}
          {[...(spelLista || [])].sort((a, b) => String(a.start || '').localeCompare(String(b.start || ''))).filter((s) => visaKlara || s.id === spelId || s.status !== 'results' || (spelLista || []).filter((x) => x.status === 'results' && x.id !== spelId).length < 2).map((s) => {
            const klar = s.status === 'results', pagar = s.status === 'ongoing';
            return (
              <button key={s.id} type="button" className={'spel-kort' + (s.id === spelId ? ' on' : '') + (klar ? ' klar' : '')} onClick={() => setSpelId(s.id)}>
                <span className="spel-tid">{s.start ? klock(s.start) : '–'}</span>
                <span className={'spel-typ typ-' + String(s.typ || '').toLowerCase()}>{s.typ}</span>
                <span className="spel-bana">{s.bana}</span>
                {(klar || pagar) && <span className={'spel-status' + (pagar ? ' pagar' : '')}>{klar ? 'Klar' : 'Pågår'}</span>}
              </button>
            );
          })}
          {(fel || (spelLista && spelLista.length === 0)) && <button type="button" className="spel-klistra" onClick={() => setMode('paste')}>Klistra in startlista</button>}
          {fel && <div className="msg err" style={{ width: '100%' }}>{fel}</div>}
        </section>
      )}
      {mode === 'paste' && <button type="button" className="spel-klistra" style={{ marginTop: 14 }} onClick={() => setMode('atg')}>‹ Tillbaka till ATG:s startlistor</button>}
      {mode === 'atg' && spelId && <LageVaxlare lage={lage} onByt={(l) => { if (l === 'titta' && lage === 'skriv') setRekVersion((v) => v + 1); setLage(l); }} />}
      {mode === 'atg' && spelId && lage === 'skriv' ? (
        <SkrivRekar key={spelId} date={date} spelId={spelId} bana={(spelLista || []).find((x) => x.id === spelId)?.bana} avdStart={sel + 1} onAvd={(a) => setSel(a - 1)} />
      ) : (<>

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
        {mode === 'atg' && atgSpel && <OmgangInsikter spel={atgSpel} date={date} onValjAvd={setSel} utanTips />}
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
                {rpOppen && <RankPanel spel={atgSpel} avd={sel} date={date} bana={(spelLista || []).find((x) => x.id === spelId)?.bana} mobil onSkriv={() => setLage('skriv')} />}
              </div>
            )}
            <div ref={listaRef} style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
            <section ref={svepRef} className="card omg-kort" style={{ flex: '1 1 620px', minWidth: 0 }}>
          {mode === 'atg' && atgSpel && (
            <div className="spel-huvud">
              <h2>{atgSpel.typ} {(spelLista || []).find((x) => x.id === spelId)?.bana || race?.bana || ''}</h2>
              <span className="muted">{races.length} {races.length === 1 ? 'lopp' : 'avdelningar'}</span>
              <span className="spel-huvud-stopp"><Nedrakning start={(spelLista || []).find((x) => x.id === spelId)?.start || atgSpel?.lopp?.[0]?.start} style={{ padding: '5px 12px', fontSize: 13 }} /></span>
            </div>
          )}
          <div ref={avdRadRef} className={'flex avdrad avd-fast' + (mode === 'atg' && atgSpel ? ' avd-flikar' : '')} style={{ margin: mode === 'atg' && atgSpel ? '0 0 16px' : '24px 0 16px' }}>
            {races.map((r, i) => {
              const n = r.horses.filter((h) => reks[h.key]?.length).length;
              const lg = mode === 'atg' ? lagen[i] : null;
              return (
                <button key={i} className={'chip' + (i === sel ? ' on' : '') + (lg?.lage === 'pagar' ? ' chip-live' : '')} onClick={() => bytAvd(i)}>
                  {lg?.lage === 'pagar' && <span className="live-prick" />}
                  {mode === 'atg' && atgSpel ? 'Avd ' + (i + 1) : r.title}{lg?.lage === 'kord' ? ` ✓${lg.vinnare ? ' ' + lg.vinnare.nr + ' vann' : ''}` : lg?.lage === 'pagar' ? ' · pågår' : ''}{n ? <span className="avd-rek"> {n} {n === 1 ? 'rek' : 'rekar'}</span> : ''}
                </button>
              );
            })}
          </div>

              {loading && <div className="row muted">Hämtar rekar…</div>}
              {(() => {
                // Loppet på en rad: villkor, väder, statistisk vinnare och länk till ATG
                const kvar = race.horses.filter((h) => !h.struken);
                const bb = kvar.map((h) => ({ h, b: bedMap[race.avd + ':' + h.nr] })).filter((x) => x.b?.plats);
                // Hur öppet loppet är: spikläge, eller hur många hästar som behövs för att täcka 80 % av vinstchansen
                const ch = kvar.length >= 3 && bb.length === kvar.length && bb.every((x) => x.b.chans != null) ? bb.slice().sort((x, y) => y.b.chans - x.b.chans) : [];
                let tackning = null;
                if (ch.length) {
                  let sum = 0, n = 0; for (const x of ch) { sum += x.b.chans; n++; if (sum >= 0.8) break; }
                  tackning = ch[0].b.chans >= 0.45 ? { typ: 'spik', h: ch[0].h, p: ch[0].b.chans } : { typ: n >= 5 ? 'oppet' : 'nagra', n };
                }
                // Där analysen tycker annorlunda än spelet: den häst som är mest underspelad
                const tror = ch.filter((x) => x.b.vardespel && Number(x.b.odds) > 1).sort((x, y) => y.b.chans * y.b.odds - x.b.chans * x.b.odds)[0];
                const info = String(race.info || '').replace(/^[^·]*·\s*(?=Lopp)/, '');
                return (
                  <div className="lopp-rad">
                    {mode === 'atg' ? <span><b>{info.split(' · ')[0]}</b>{info.includes(' · ') ? ' · ' + info.split(' · ').slice(1).join(' · ') : ''}</span> : <span><b>{race.title}</b>{race.info ? ' · ' + race.info : ''}</span>}
                    {race.bana && race.start && <Vader bana={race.bana} start={race.start} />}
                    {tackning && (
                      <span className="lopp-topp" title="Räknat på analysens vinstchans för varje häst. Dina rekar räknas inte in.">
                        {tackning.typ === 'spik'
                          ? <><b className="lt-spik">Spikläge</b> · <a href={'/hast/' + encodeURIComponent(tackning.h.name)} className="etta">{tackning.h.nr} {tackning.h.name}</a> har {Math.round(tackning.p * 100)} % chans</>
                          : <><b className={tackning.typ === 'oppet' ? 'lt-oppet' : ''}>{tackning.typ === 'oppet' ? 'Öppet lopp' : 'Några hästar'}</b> · {tackning.n} hästar täcker 80 %</>}
                        {atgSpel?.lopp?.[sel]?.land && atgSpel.lopp[sel].land !== 'SE' && <> · <span className="lt-utl" title="För utländska hästar har Rekbanken bara de lopp som ATG har sänt, så analysen bygger på färre starter.">Utländskt lopp: analysen är osäkrare</span></>}
                        {tror && <> · Analysen tror mer på <a href={'/hast/' + encodeURIComponent(tror.h.name)} className="etta">{tror.h.nr} {tror.h.name}</a> ({Math.round(tror.b.chans * 100)} % mot oddsets {Math.round(100 / tror.b.odds)} %)</>}
                      </span>
                    )}
                    {mode === 'atg' && atgLopp(date, race.bana, race.loppNr) && <a className="lopp-atg" href={atgLopp(date, race.bana, race.loppNr)} target="_blank" rel="noopener noreferrer">ATG ↗</a>}
                    {mode === 'atg' && atgSpel?.lopp?.[sel] && (
                      <button type="button" className={'lopp-i' + (loppInfo ? ' on' : '')} onClick={() => setLoppInfo((x) => !x)} aria-expanded={loppInfo} aria-label="Visa allt om loppet" title="Allt om loppet">i</button>
                    )}
                    {mode === 'atg' && loppInfo && atgSpel?.lopp?.[sel] && (() => {
                      const l = atgSpel.lopp[sel];
                      const kvar = (l.hastar || []).filter((h) => !h.struken).length, strukna = (l.hastar || []).length - kvar;
                      const fakta = [
                        ['Avdelning', `${l.titel} · lopp ${l.loppNr} på ${l.bana}`],
                        ['Start', l.start ? new Date(l.start).toLocaleString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null],
                        ['Distans', [l.distans && `${l.distans} m`, l.startmetod].filter(Boolean).join(' · ')],
                        ['Startande', `${kvar} hästar${strukna ? ` (${strukna} strukna)` : ''}`],
                        ['Underlag', underlagText(l.underlag)],
                        ['Pris', l.pris],
                        ['Villkor', l.villkor]
                      ].filter(([, v]) => v);
                      return (
                        <div className="lopp-info">
                          {l.namn && l.namn !== l.titel && <div className="li-namn">{l.namn}</div>}
                          <dl>{fakta.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}
              {mode === 'atg' && experter[race.avd] && <Experter data={experter[race.avd]} chans={new Map(race.horses.map((h) => [h.nr, bedMap[race.avd + ':' + h.nr]?.chans]).filter((x) => x[1] != null))} />}
              {mode === 'atg' && atgSpel && <div className="hrad-th"><span /><span>Häst</span><span>Odds</span><span>{atgSpel.typ} %</span><span>Din rank</span></div>}
              {[...race.horses].sort((a, b) => (a.struken ? 1 : 0) - (b.struken ? 1 : 0)).filter((h) => !h.struken || visaStrukna).map((h) => {
                const alla = reks[h.key] || [];
                const list = alla.filter((r) => !r.forfattare);
                const andras = alla.filter((r) => r.forfattare);
                const last = list[0];
                const kanRanka = mode === 'atg' && atgSpel && !h.struken && !rankLage.last;
                const grupp = rankLage.grupper[race.avd + ':' + h.nr] || null;
                const sp = h.spar && sparStat.get(race.bana + '|' + race.startmetod)?.get(h.spar);
                const f = !h.struken && forandring(oddsHist.get(race.avd + ':' + h.nr), h.odds, h.spelprocent, race.start);
                const nyKusk = h.kusk && forra.get(h.key)?.kusk && forra.get(h.key).kusk !== h.kusk && !h.struken;
                const bev = bevakadeSet.has(h.key);
                return (
                  <div key={h.nr + h.key} id={'hrad-' + h.nr} className={'hrad' + (notisHast.includes(h.nr) && fran.current.avd === race.avd ? ' notis-hast' : '') + (last || andras.length ? '' : ' none') + (mode === 'atg' && atgSpel ? ' med-abc' : '') + (h.struken ? ' struken' : '')}>
                    {mode === 'atg' && atgSpel && (
                      <div className="hrad-abc" aria-label={'Ranka ' + h.name}>
                        {!h.struken && ['A', 'B', 'C'].map((g) => (
                          <button key={g} disabled={!kanRanka} onClick={() => window.dispatchEvent(new CustomEvent('rank-satt', { detail: { spelId: atgSpel.id, avd: race.avd, nr: h.nr, g } }))}
                            className={'abc-k ' + g + (grupp === g ? ' on' : grupp ? ' av' : '')} title={grupp === g ? `Ta bort ${h.name} ur ${g}` : `Lägg ${h.name} i ${g}`}>{g}</button>
                        ))}
                      </div>
                    )}
                    <div className={'hrad-kropp klickbar' + (utfalld === h.key ? ' oppen' : '')} onClick={(e) => { if (e.target.closest('button,a,input,textarea,select,.hrad-rektext')) return; setUtfalld(utfalld === h.key ? null : h.key); }}>
                      <div className="nr">{h.nr}</div>
                      <div className="hrad-info">
                        <div className="hrad-namn">
                          <Link href={'/hast/' + encodeURIComponent(h.name)}>{h.name}</Link>
                          {h.fakta && <button className="hrad-fakta" onClick={() => setOppen(oppen === h.key ? null : h.key)}>{oppen === h.key ? 'Dölj' : 'Fakta'}</button>}
                        </div>
                        <div className="hrad-rad2">
                          {h.info && <span>{h.info}</span>}

                        <div className="hrad-chips">
                          {h.struken && <span className="hc hc-rod">Struken</span>}
                          {bedMap[race.avd + ':' + h.nr]?.vardespel && !h.resultat && !h.struken && <span className={'hc hc-skrall' + (bedMap[race.avd + ':' + h.nr].tidigt ? ' tidigt' : '')} title={`Analysen ger ${Math.round(bedMap[race.avd + ':' + h.nr].chans * 100)} % vinstchans. Oddset ${String(h.odds).replace('.', ',')} motsvarar ${Math.round(100 / h.odds)} %.${bedMap[race.avd + ':' + h.nr].tidigt ? ' Tidigt odds: ändras ofta mycket före start.' : ''}`}>Värdespel</span>}
                          {h.resultat && !h.struken && <span className="hc hc-gron">Resultat: {h.resultat}</span>}
                          {f && <span className={'hc ' + (f.in ? 'hc-gron' : 'hc-rod')} title={'Jämfört med ' + klock(f.sedan) + ': ' + [f.odds && `odds ${fmtOdds(f.odds.fran)} → ${fmtOdds(f.odds.nu)}`, f.procent && `${atgSpel?.typ || ''} ${fmtProcent(f.procent.fran)} → ${fmtProcent(f.procent.nu)}`].filter(Boolean).join(' · ')}>{f.in ? '▲ Pengar in' : '▼ Pengar ut'}{f.odds ? ` ${fmtOdds(f.odds.fran)} → ${fmtOdds(f.odds.nu)}` : ''}</span>}
                          {nyKusk && <span className="hc hc-orange" title={`Ny kusk. Förut ${forra.get(h.key).kusk}, förra starten ${forra.get(h.key).datum} på ${forra.get(h.key).bana}`}>⇄ ny kusk</span>}
                          {(spEtiketter.get(h.key) || []).map((n) => <span key={n} className="hc hc-mork">⚡ {n}</span>)}
                          {sp && sp.starter >= MIN_SPAR && !h.struken && <span className="hc" title={`${sp.segrar} segrar på ${sp.starter} starter från spår ${h.spar} på ${race.bana} med ${String(race.startmetod).toLowerCase()}start senaste året`}>Spår {h.spar} vinner {procent(sp.segrar, sp.starter)} %</span>}
                        </div>
                        </div>
                      </div>
                      <div className="hrad-rek">
                        {oppen === h.key && h.fakta && (
                          <div style={{ background: '#faf9f6', border: '1px solid #ebe8df', borderRadius: 10, padding: '10px 14px', marginBottom: 8 }}>
                            <HastInfo info={h.fakta} kompakt />
                          </div>
                        )}
                        {(() => {
                          // Visa senaste reken som har text; rekar som bara är en rankning (betyg och plats) hoppas över
                          const visa = list.find((r) => r.comment?.trim()) || null;
                          if (!visa) return null;
                          const idagsLopp = visa.race_date === date;
                          const fler = list.filter((r) => r.comment?.trim()).length - 1;
                          return (
                            <>
                              <div className="hrad-rekhuvud">
                                {!idagsLopp && visa.rating && <span className="hrad-betyg" title="Betyget han gav då">{bokstav(visa.rating)}</span>}
                                <span>{idagsLopp ? 'Idag' : 'Från ' + fmtDate(visa.race_date)}{visa.track ? ' · ' + visa.track : ''}{skrivenText(visa) ? ' · ' + skrivenText(visa) : ''}</span>
                                {fler > 0 && <Link href={'/hast/' + encodeURIComponent(h.name)}>+{fler} äldre</Link>}
                              </div>
                              <div className={'hrad-rektext' + (helaRek === h.key || utfalld === h.key ? ' hel' : '')} onClick={() => setHelaRek(helaRek === h.key ? null : h.key)} title={helaRek === h.key ? 'Visa mindre' : 'Visa hela'}>”<FetText text={visa.comment} />”</div>
                            </>
                          );
                        })()}
                        {andras.length > 0 && (
                          <div className="hrad-andra" title={andras[0].comment || ''}>
                            <span className="fran">Från {andras[0].forfattare}</span> {andras[0].comment?.trim() ? <>”<FetText text={andras[0].comment} />”</> : <span className="muted">{fmtDate(andras[0].race_date)}</span>}{andras.length > 1 ? <span className="muted"> · {andras.length} rekar från andra</span> : null}
                          </div>
                        )}
                      </div>
                      {!h.struken && (h.odds || h.spelprocent != null) && (
                        <div className="hrad-tal">
                          <b title="Vinnarodds">{h.odds ? fmtOdds(h.odds) : '–'}</b>
                          <span title={(atgSpel?.typ || '') + ' spelprocent'}>{h.spelprocent != null ? fmtProcent(h.spelprocent) : ''}</span>
                        </div>
                      )}
                      <div className="hrad-ikoner">
                        <button className={'hi hi-stj' + (bev ? ' on' : '')} title={bev ? 'Sluta bevaka' : 'Bevaka hästen'} aria-label={bev ? 'Sluta bevaka' : 'Bevaka hästen'} onClick={() => vaxlaBevaka(h)}>
                          <svg viewBox="0 0 24 24" fill={bev ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
                        </button>
                        <button className={'hi hi-rek' + (list.length ? ' har' : '') + (skriverFor === h.key ? ' oppen' : '')} title={'Skriv rek om ' + h.name} aria-label={'Skriv rek om ' + h.name} onClick={() => setSkriverFor(skriverFor === h.key ? null : h.key)}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
                        </button>
                      </div>
                    </div>
                    {utfalld === h.key && (() => {
                      const bd = bedMap[race.avd + ':' + h.nr];
                      const pl = (x) => (x.plats ? x.plats + ':a' : x.galopp || x.res === 'galopp' ? 'gal' : x.res === 'disk' ? 'disk' : '0');
                      const ok = (x) => x.plats && x.plats <= 3;
                      return (
                        <div className="hrad-ut">
                          {bd?.ord ? (
                            <div className="hrad-ut-bed">
                              <div className="hk2-ord-etikett">Bedömning</div>
                              <div className="hrad-ut-ord">{bd.ord}{bd.vardespel && <span className={'hk2-skrall' + (bd.tidigt ? ' tidigt' : '')} style={{ margin: '0 0 0 8px', verticalAlign: 3 }}>{bd.tidigt ? 'Värdespel · tidigt odds' : 'Värdespel'}</span>}</div>
                              {bd.chans != null && <div className="hrad-ut-chans">Vinstchans <b>{Math.round(bd.chans * 100)} %</b>{h.odds > 1 && <> · oddset motsvarar {Math.round(100 / h.odds)} %</>}</div>}
                              <div className="hk2-skala">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i <= bd.niva ? 'p' : ''} />)}</div>
                              {bd.nyckel ? (
                                <div className="hrad-nyckel">
                                  <span><b>{bd.nyckel.starter}</b> starter senaste året</span>
                                  <span><b>{bd.nyckel.topp3}</b> topp 3{bd.nyckel.starter ? ` (${Math.round((bd.nyckel.topp3 / bd.nyckel.starter) * 100)} %)` : ''}</span>
                                  <span><b>{bd.nyckel.segrar}</b> {bd.nyckel.segrar === 1 ? 'seger' : 'segrar'}</span>
                                  {bd.nyckel.senast.length > 0 && <span>Senast <b>{bd.nyckel.senast.join(' · ')}</b></span>}
                                </div>
                              ) : <p className="hrad-ut-text">{bd.text}</p>}
                              {(() => { const e = experter[race.avd]?.rank.find((r) => r.nr === h.nr); return e?.plats ? <div className="ex-hastrad"><b>Experterna: {e.plats}:a i loppet</b> · {e.antal} av {experter[race.avd].kallor} {experter[race.avd].kallor === 1 ? 'källa' : 'källor'} tipsar {h.name}</div> : null; })()}
                              {!h.struken && <Speltrend lista={oddsHist.get(race.avd + ':' + h.nr)} procentNu={h.spelprocent} typ={atgSpel?.typ} />}
                              {bd.galopp && <div className={'galopp-rad' + (bd.galopp.andrat ? ' andrat' : '')}><b>{bd.galopp.t}</b><span>{bd.galopp.d}</span><a className="galopp-sok" href={'https://www.google.com/search?q=' + encodeURIComponent('"' + h.name + '" intervju')} target="_blank" rel="noopener noreferrer">Sök intervju ↗</a></div>}
                              <div className="hrad-ut-skal">
                                {bd.skal?.rader?.length ? (<>
                                  {bd.chans != null && <div className="vf-sum-kort">Analysen {Math.round(bd.chans * 100)} % · oddset {Math.round(bd.skal.oddsChans * 100)} %</div>}
                                  {bd.skal.rader.slice(0, 4).map((r) => <div key={r.g} className={'vf-rad ' + (r.f > 1 ? 'upp' : 'ner')}><span className="vf-f">{r.f > 1 ? '▲' : '▼'} {Math.round(Math.abs(r.f - 1) * 100)} %</span><span className="vf-t"><b>{r.t}</b><span>{r.d}</span></span></div>)}
                                </>) : (<>
                                  {bd.forL?.slice(0, 2).map((x, i) => <div key={'f' + i}><span className="hk2-sl f">För</span><b>{x.t}</b><span className="hrad-d">{x.d}</span><Brickor lista={x.br} max={5} /></div>)}
                                  {bd.emotL?.slice(0, 2).map((x, i) => <div key={'e' + i}><span className="hk2-sl e">Emot</span><b>{x.t}</b><span className="hrad-d">{x.d}</span><Brickor lista={x.br} max={5} /></div>)}
                                </>)}
                              </div>
                            </div>
                          ) : <div className="hrad-ut-bed muted" style={{ fontSize: 13.5 }}>För få starter i travdatabasen för en bedömning.</div>}
                          <div className="hrad-ut-starter">
                            <div className="hk2-ord-etikett" style={{ marginBottom: 6 }}>Senaste starterna</div>
                            {bd?.senaste?.length ? (
                              <table className="hrad-ut-tab"><tbody>
                                {bd.senaste.map((x, i) => (
                                  <tr key={i}>
                                    <td>{fmtDate(x.datum).replace(/ 20\d\d$/, '')}</td><td>{x.bana}</td>
                                    <td className="m">{x.distans ? `${x.distans}${x.startmetod === 'Volt' ? 'v' : 'a'}` : ''}{x.spar ? ` · ${x.spar}` : ''}</td>
                                    <td className="m">{x.kusk}</td>
                                    <td className="r"><span className={'hrad-pl' + (ok(x) ? ' ok' : pl(x) === 'gal' || pl(x) === 'disk' ? ' gal' : '')}>{pl(x)}</span></td>
                                    <td className="r m">{x.odds ? fmtOdds(x.odds) : ''}</td>
                                  </tr>
                                ))}
                              </tbody></table>
                            ) : <div className="muted" style={{ fontSize: 13.5 }}>Inga starter i travdatabasen.</div>}
                            <Link href={'/hast/' + encodeURIComponent(h.name)} className="hk2-pill" style={{ marginTop: 10 }}>Hela hästkortet<svg className="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3.5L10.5 8 6 12.5" /></svg></Link>
                          </div>
                        </div>
                      );
                    })()}
                    {skriverFor === h.key && (
                      <div className="hrad-snabbrek">
                        <SnabbRek hast={h.name} nasta={mode === 'atg' ? { datum: date, avd: race.title, bana: race.bana, nr: h.nr, spar: h.spar, distans: race.distans || null, startmetod: race.startmetod, gameId: spelId } : null}
                          stang={() => setSkriverFor(null)} sparad={() => { setSkriverFor(null); rekarFor(keys).then(setReks); }} />
                      </div>
                    )}
                  </div>
                );
              })}
              {race.horses.some((h) => h.struken) && <button type="button" className="hrad-strukna" onClick={() => setVisaStrukna(!visaStrukna)}>{visaStrukna ? 'Dölj strukna' : `${race.horses.filter((h) => h.struken).length} ${race.horses.filter((h) => h.struken).length === 1 ? 'struken' : 'strukna'} ›`}</button>}
            </section>
            {mode === 'atg' && atgSpel && <div className="rp-sida" style={{ flex: '0 0 420px', alignSelf: 'stretch' }}><RankPanel spel={atgSpel} avd={sel} date={date} bana={(spelLista || []).find((x) => x.id === spelId)?.bana} onSkriv={() => setLage('skriv')} /></div>}
            </div>
            </>
          )}
        </>
      )}
      </>)}
    </main>
  );
}
