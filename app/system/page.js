'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { tillState, rankOrdning } from '@/lib/anteckning';
import { fmtProcent } from '@/lib/rek';
import Nedrakning from '@/components/Nedrakning';
import SpelKort from '@/components/SpelKort';
import Info from '@/components/Info';

// Färdigt system från din rankning (A, B, C) och procent i Ny rek
const GF = { A: '#2f5a46', B: '#c98a4b', C: '#8b3a3a', '': '#9aa59f' };
import { byggAtgFil, kanFil, laddaNer } from '../../lib/atgFil';
import { reducera, slaIhop, skrallKorr } from '../../lib/reducera';
import { experterFor } from '@/lib/experter';
import { sparaSpelat } from '@/lib/spelade';
import { bedomOmgang } from '@/lib/bedomningLogg';
// Radpris per spelform. V4 bekräftad mot ATG:s filinlämning 2026-12-31 (50 rader = 100 kr). ATG:s egen kostnad vid uppladdningen gäller alltid.
// Bekräftat mot ATG:s tabell "ATG minimum stakes and takeout rates" (lägsta insats per rad).
// Högst antal system (kuponger) per spelare och omgång enligt spelreglerna kap. 1 § 25.
const MAX_SYSTEM = { V86: 5000, V75: 5000, V85: 5000, GS75: 5000, V64: 2000, V65: 2000, V5: 500, V4: 500 };
const RADPRIS = { V75: 0.6, V86: 0.25, V85: 0.5, V65: 1, V64: 1, V5: 1, V4: 2, GS75: 1, DD: 5, LD: 5 };
const idag = () => new Date().toLocaleDateString('sv-SE');
const kr = (n) => n.toLocaleString('sv-SE', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr';

const flyttaDag = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv-SE'); };
const dagRubrik = (d) => {
  const sk = Math.round((new Date(d + 'T12:00:00') - new Date(idag() + 'T12:00:00')) / 864e5);
  const v = new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });
  return (sk === 0 ? 'Idag, ' : sk === 1 ? 'Imorgon, ' : sk === -1 ? 'Igår, ' : '') + v;
};

export default function System() {
  const [date, setDate] = useState(null);
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [ant, setAnt] = useState(undefined);
  const [lage, setLage] = useState('budget');
  const [budget, setBudget] = useState(300);
  const [manuellt, setManuellt] = useState({}); // avd:nr -> true/false
  const laddad = useRef(null); // vilket spels sparade val som är inlästa
  const [klar, setKlar] = useState(false); // false = startläget (välj spel och grund), true = systemet
  const [ark, setArk] = useState(null); // vilket ark som är öppet: spel, kalla, storlek, spik, red
  const [redOpen, setRedOpen] = useState(null); // vilket villkor som är utfällt i arket Reducera
  const [meny, setMeny] = useState(false);
  const [kalla, setKalla] = useState('egen'); // vad A, B och C kommer från: egen rankning, experterna eller analysen
  const [extern, setExtern] = useState({}); // { experter: {...}, analys: {...} } per spel
  const [kopierat, setKopierat] = useState(false);
  const [filFel, setFilFel] = useState('');
  const [filKlar, setFilKlar] = useState(false);
  // Reducering: av från början, då är det ett vanligt system
  const [red, setRed] = useState(false);
  const [minA, setMinA] = useState(null);
  const [maxC, setMaxC] = useState(null);
  const [spelMin, setSpelMin] = useState('');
  const [spelMax, setSpelMax] = useState('');
  const [felsteg, setFelsteg] = useState(0);
  const [minExp, setMinExp] = useState(null); // minst så många av experternas hästar per rad
  const [utgang, setUtgang] = useState({}); // avd:nr -> true: minst en av dem måste vinna
  useEffect(() => { setSimVinn({}); }, [spelId]);
  const [antalSpik, setAntalSpik] = useState(null);
  const [vy, setVy] = useState('rutnat'); // rutnät eller kort
  const [poangG, setPoangG] = useState({ A: 3, B: 2, C: 1 }); // poäng per grupp
  const [poangEgen, setPoangEgen] = useState({}); // avd:nr -> egna poäng, satta i rutnätet
  const [poangMin, setPoangMin] = useState('');
  const [poangMax, setPoangMax] = useState('');
  const [minUtd, setMinUtd] = useState(null); // ta bort rader som ungefär betalar mindre än så här
  const [autoMal, setAutoMal] = useState(null); // null, 'chans' eller 'varde'
  const [autoBudget, setAutoBudget] = useState(200);
  const [simVinn, setSimVinn] = useState({}); // avd -> nr: vinnare du fyllt i själv för att se hur systemet står sig
  const [flik, setFlik] = useState('hastar');
  const [visaAlla, setVisaAlla] = useState({});
  useEffect(() => { try { const v = localStorage.getItem('system-vy'); if (v) setVy(v); } catch {} }, []);
  const bytVy = (v) => { setVy(v); try { localStorage.setItem('system-vy', v); } catch {} }; // null = Rekbanken väljer, annars så många spikar
  async function kopiera() { try { await navigator.clipboard.writeText(`${typ} ${spel?.lopp?.[0]?.bana || ''}\n` + avd.map((a, i) => `${a.l.titel}: ${per[i].map((x) => x.h.nr).sort((p, q) => p - q).join(' ')}`).join('\n') + `\n${rader} rader, ${kr(kostnad)}`); setKopierat(true); setTimeout(() => setKopierat(false), 2000); } catch {} }
  // Laddar ner filen. Själva länken till ATG öppnas av webbläsaren som en vanlig länk, så att den inte blockeras.
  function spelaPaAtg() {
    const f = byggAtgFil(spelId, per.map((x) => x.map((y) => y.h.nr)), pris, new Date(), redRes?.rader || null);
    if (f.fel) { setFilFel(f.fel); return false; }
    setFilFel('');
    laddaNer(f);
    setFilKlar(true);
    // Spara systemet för vinstgrafen under Analys
    const kuponger = redRes?.rader ? slaIhop(redRes.rader) : [per.map((x) => x.map((y) => y.h.nr).sort((p, q) => p - q))];
    sparaSpelat({ spelId, datum: date, bana: spel?.lopp?.[0]?.bana, typ, pris, kostnad, rader, kuponger }).catch(() => {});
    return true;
  }


  useEffect(() => { const q = new URLSearchParams(location.search); setDate(q.get('date') || idag()); if (q.get('game')) setSpelId(q.get('game')); }, []);
  useEffect(() => {
    if (!date) return;
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      const l = d.spel || [];
      setSpelLista(l);
      // Behåll valt spel om det finns den här dagen, annars första spelet som inte är avgjort
      setSpelId((x) => (l.some((s) => s.id === x) ? x : (l.find((s) => s.status !== 'results') || l[0])?.id || null));
    });
  }, [date]);
  useEffect(() => {
    if (!spelId) return;
    fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((r) => r.json()).then(setSpel);
    supabase.from('anteckningar').select('text, meta').eq('game_id', spelId).maybeSingle().then(({ data }) => setAnt(data || null));
    try {
      const sparat = JSON.parse(localStorage.getItem('system:' + spelId) || 'null');
      laddad.current = null;
      const v = sparat || {};
      setLage(v.lage || 'budget'); setBudget(v.budget || 300); setManuellt(v.manuellt || {});
      setKalla(v.kalla || 'egen'); setAntalSpik(v.antalSpik ?? null); setRed(!!v.red);
      setMinA(v.minA ?? null); setMaxC(v.maxC ?? null); setSpelMin(v.spelMin ?? ''); setSpelMax(v.spelMax ?? ''); setFelsteg(v.felsteg || 0);
      setMinExp(v.minExp ?? null); setUtgang(v.utgang || {}); setPoangG(v.poangG || { A: 3, B: 2, C: 1 }); setPoangEgen(v.poangEgen || {});
      setPoangMin(v.poangMin ?? ''); setPoangMax(v.poangMax ?? ''); setMinUtd(v.minUtd ?? null); setAutoMal(v.autoMal ?? null); setAutoBudget(v.autoBudget || 200); setKlar(!!v.klar); setArk(null); setFlik('hastar');
      setTimeout(() => { laddad.current = spelId; }, 0);
    } catch {}
    try { history.replaceState(null, '', `/system?date=${date}&game=${encodeURIComponent(spelId)}`); } catch {}
  }, [spelId, date]);
  const allaVal = { lage, budget, manuellt, kalla, antalSpik, red, minA, maxC, spelMin, spelMax, felsteg, minExp, utgang, poangG, poangEgen, poangMin, poangMax, minUtd, autoMal, autoBudget, klar };
  useEffect(() => {
    if (!spelId) return;
    if (laddad.current !== spelId) return; // spara inte förrän det här spelets val är inlästa
    try { localStorage.setItem('system:' + spelId, JSON.stringify(allaVal)); } catch {}
  }, [spelId, JSON.stringify(allaVal)]);

  useEffect(() => {
    // Analysen behövs även för egen rankning: den avgör spikar när du inte har satt egna procent
    const k = kalla === 'egen' || kalla === 'varde' ? 'analys' : kalla;
    if (!spel?.lopp || !date || extern[k + spelId]) return;
    const klar = (v) => setExtern((e) => ({ ...e, [k + spelId]: v || {} }));
    if (k === 'experter') experterFor(date, spel.lopp).then(klar).catch(() => klar({}));
    else bedomOmgang(spel, date).then(klar).catch(() => klar({}));
  }, [kalla, spel, date, spelId]);

  useEffect(() => {
    if (!red || minExp == null || !spel?.lopp || !date || extern['experter' + spelId]) return;
    experterFor(date, spel.lopp).then((v) => setExtern((e) => ({ ...e, ['experter' + spelId]: v || {} }))).catch(() => {});
  }, [red, minExp, spel, date, spelId]);

  const typ = spel?.typ || 'V75';
  const pris = RADPRIS[typ] ?? 1;

  // Underlag per avdelning: rankade hästar med grupp och procent
  const avd = useMemo(() => {
    if (!spel || ant === undefined) return [];
    const st = tillState(ant?.text || '', spel);
    const rank = ant?.meta?.rank || {}, procent = ant?.meta?.procent || {};
    const ext = kalla === 'egen' || kalla === 'varde' ? null : extern[kalla + spelId];
    // Gör om experternas poäng eller analysens vinstchans till A, B och C med procent
    const grupper = (l, lista) => {
      const sum = lista.reduce((t, x) => t + Math.max(0, x.v), 0) || 1;
      let ack = 0;
      return lista.filter((x) => x.v > 0).sort((a, b) => b.v - a.v).map((x, i, arr) => {
        const p = Math.round((x.v / sum) * 100);
        // A: bästa hästen och de som ligger nära den. B: tills hästarna täcker 85 %. C: resten med minst 1 %.
        const g = i === 0 || x.v >= arr[0].v * 0.6 ? 'A' : ack < 85 ? 'B' : 'C';
        ack += p;
        return { h: l.hastar.find((h) => h.nr === x.nr), g, r: i + 1, p };
      }).filter((x) => x.h && !x.h.struken && (x.g !== 'C' || x.p >= 1));
    };
    return spel.lopp.map((l) => {
      let utanAnalys = false;
      // Värde: din procent (annars analysens) mot hur hästen spelas, V-procenten och vinnaroddset.
      // Spelvärd = din chans är minst 1,25 gånger spelets och minst 8 %. A = mest värde, B = övriga spelvärda, C = din starkaste häst som säkring.
      const anaV = extern['analys' + spelId];
      const varde = () => {
        // Vinnaroddset är den bästa skattningen av verklig chans, V-procenten styr utdelningen. Värde = chans mot V-procent.
        const kvar = l.hastar.filter((h) => !h.struken);
        const oddsSum = kvar.reduce((t, h) => t + (Number(h.odds) > 1 && Number(h.odds) < 99.99 ? 1 / Number(h.odds) : 0), 0);
        const lista = kvar.map((h) => {
          const egen = procent[l.avd + ':' + h.nr];
          const op = oddsSum && Number(h.odds) > 1 && Number(h.odds) < 99.99 ? (100 / Number(h.odds)) / oddsSum : null;
          const raw = egen != null && egen > 0 ? egen : anaV?.[l.avd + ':' + h.nr]?.chans != null ? anaV[l.avd + ':' + h.nr].chans * 100 : op;
          const min = raw != null ? skrallKorr(raw) : null;
          const vp = Number(h.spelprocent) || null;
          return { h, min, vp, op, kvot: min != null && vp ? min / vp : null, egen: egen != null && egen > 0 };
        }).filter((x) => x.min != null);
        const vard = lista.filter((x) => x.kvot >= 1.25 && x.min >= 5).sort((a, b) => b.kvot * b.min - a.kvot * a.min);
        const sak = lista.filter((x) => !vard.includes(x)).sort((a, b) => b.min - a.min)[0];
        return [...vard.map((x, i) => ({ ...x, g: i === 0 ? 'A' : 'B' })), ...(sak ? [{ ...sak, g: 'C' }] : [])]
          .map((x, i) => ({ h: x.h, g: x.g, r: i + 1, p: Math.round(x.min), vp: x.vp, op: x.op, kvot: x.kvot }));
      };
      const o = kalla === 'varde' ? varde() : kalla === 'egen' 
        ? rankOrdning(l, st, rank).filter((x) => !x.h.struken).map((x) => ({ ...x, p: procent[l.avd + ':' + x.h.nr] || 0 }))
        : kalla === 'experter'
          ? (ext?.[l.avd]?.rank?.length ? grupper(l, ext[l.avd].rank.map((r) => ({ nr: r.nr, v: r.poang })))
            : grupper(l, l.hastar.filter((h) => !h.struken).map((h) => ({ nr: h.nr, v: Number(h.spelprocent) || 0 }))))
          : (() => {
            // Analysen kräver riktiga odds. Har bara några hästar en vinstchans än ordnas avdelningen efter spelprocenten.
            const kvar = l.hastar.filter((h) => !h.struken);
            const med = kvar.filter((h) => ext?.[l.avd + ':' + h.nr]?.chans != null);
            if (med.length >= kvar.length / 2) return grupper(l, kvar.map((h) => ({ nr: h.nr, v: (ext?.[l.avd + ':' + h.nr]?.chans || 0) * 100 })));
            utanAnalys = true;
            return grupper(l, kvar.map((h) => ({ nr: h.nr, v: Number(h.spelprocent) || 0 })));
          })();
      // Spik: en ensam A-häst som är tydligt starkast. Med egna procent krävs minst 30 %.
      // Utan egna procent används analysens vinstchans: minst 35 %, eller minst 25 % och dubbelt så stor som näst bästa.
      const A = o.filter((x) => x.g === 'A');
      const ana = extern['analys' + spelId];
      const chans = (nr) => ana?.[l.avd + ':' + nr]?.chans ?? null;
      const tydlig = (nr) => {
        const c = chans(nr); if (c == null) return false;
        const andra = l.hastar.filter((h) => !h.struken && h.nr !== nr).map((h) => chans(h.nr) || 0).sort((a, b) => b - a)[0] || 0;
        return c >= 0.35 || (c >= 0.25 && c >= andra * 2);
      };
      const spik = A.length === 1 && (kalla === 'varde' ? A[0].p >= 40 && !o.some((x) => x.g === 'B') : A[0].p >= 30 || (kalla === 'egen' && !A[0].p && tydlig(A[0].h.nr))) ? A[0].h.nr : null;
      // Hästar som inte är rankade går att trycka in för hand. De väljs aldrig automatiskt.
      const rankade = new Set(o.map((x) => x.h.nr));
      const ovr = l.hastar.filter((h) => !h.struken && !rankade.has(h.nr))
        .map((h) => ({ h, g: '', r: null, p: 0, spelad: h.spelprocent }))
        .sort((x, y) => (y.spelad || 0) - (x.spelad || 0) || x.h.nr - y.h.nr);
      for (const x of o) x.ch = chans(x.h.nr);
      // Hur självklar avdelningens bästa häst är: dess procent (eller analysens) minus näst bästas
      // Spiken tas bland dina A-hästar. En ensam A går före avdelningar med flera A, därefter avgör marginalen.
      const vd = (x) => x.p || (x.ch != null ? x.ch * 100 : 0);
      const bas = A.length ? A : o;
      const varden = o.map(vd).sort((a, b) => b - a);
      const styrka = !o.length ? -1e6 : (A.length === 1 ? 1000 : A.length ? 0 : -1000) + (varden[0] || 0) - (varden[1] || 0);
      const topp = bas.length ? [...bas].sort((a, b) => vd(b) - vd(a))[0].h.nr : null;
      return { l, o, ovr, alla: [...o, ...ovr], spik, styrka, topp, utanAnalys, utanTips: kalla === 'experter' && ext && !ext[l.avd]?.rank?.length };
    });
  }, [spel, ant, kalla, extern, spelId]);

  // Spikar: automatiskt efter reglerna ovan, eller de N avdelningar där bästa hästen är mest självklar
  const spikar = useMemo(() => {
    const m = new Map();
    if (antalSpik == null) { for (const a of avd) if (a.spik) m.set(a.l.avd, a.spik); return m; }
    [...avd].filter((a) => a.topp != null).sort((x, y) => y.styrka - x.styrka).slice(0, antalSpik).forEach((a) => m.set(a.l.avd, a.topp));
    return m;
  }, [avd, antalSpik]);

  // Grundval efter läge
  const val = useMemo(() => {
    const v = {};
    const sattIn = (a, nr) => { v[a.l.avd + ':' + nr] = true; };
    // Efter budget: bästa täckning. Varje häst får en vinstchans (din procent, annars analysens, annars spelprocenten).
    // Rekbanken lägger till den häst som ökar systemets chans mest per krona, tills budgeten är slut.
    // Bakåttest på 650 V75, V86 och V64 2022–2023: nästan dubbelt så många system med alla rätt som det gamla urvalet.
    if (lage === 'budget') {
      // Med Värde lutar valet mot hästar som V-spelarna undervärderar, och hästar som spelas mycket mer än chansen väljs inte.
      // Vikt = chans × (chans / V-procent)^0,35. Bakåttest 1 485 omgångar 2019–2023: mer tillbaka per krona än ren chans vid 100–200 och 1 500 rader.
      const anaB = extern['analys' + spelId] || {};
      const chansP = (a, x) => (x.p && (kalla === 'egen' || (kalla === 'varde' && x.egen))) ? x.p : anaB[a.l.avd + ':' + x.h.nr]?.chans != null ? anaB[a.l.avd + ':' + x.h.nr].chans * 100 : null;
      const vikt = (x) => Math.max(0.1, x.vk ?? ((kalla === 'egen' && x.p) ? x.p : x.ch != null ? x.ch * 100 : Number(x.h.spelprocent) || 0));
      const legs = avd.map((a) => {
        const fast = antalSpik != null && antalSpik > 0 ? spikar.get(a.l.avd) : null;
        let bas = a.o;
        if (kalla === 'varde') {
          bas = a.alla.map((x) => {
            const c = chansP(a, x); const v = Number(x.h.spelprocent) || null;
            if (c == null || !v) return { ...x, vk: c ?? v ?? 0 };
            return { ...x, vk: c * Math.pow(skrallKorr(c) / v, 0.35), over: v > 1.5 * c };
          }).filter((x) => !x.over);
        }
        const kand = bas.filter((x) => manuellt[a.l.avd + ':' + x.h.nr] !== false).sort((p, q) => vikt(q) - vikt(p));
        const valda = new Set(a.alla.filter((x) => manuellt[a.l.avd + ':' + x.h.nr]).map((x) => x.h.nr));
        if (fast != null) valda.add(fast);
        else if (!valda.size && kand[0]) { valda.add(kand[0].h.nr); if (antalSpik === 0 && kand[1]) valda.add(kand[1].h.nr); }
        const summa = () => (kalla === 'varde' ? bas : a.alla).filter((x) => valda.has(x.h.nr)).reduce((t, x) => t + vikt(x), 0);
        return { a, kand, valda, fast, summa };
      });
      let rader = legs.reduce((t, g) => t * Math.max(1, g.valda.size), 1);
      for (;;) {
        let bast = null, bastG = -1, nasta = null;
        for (const g of legs) {
          if (g.fast != null) continue;
          const x = g.kand.find((y) => !g.valda.has(y.h.nr));
          const n = g.valda.size;
          if (!x || !n || (rader / n) * (n + 1) * pris > budget) continue;
          const S = g.summa();
          const vinst = Math.log((S + vikt(x)) / S) / Math.log((n + 1) / n);
          if (vinst > bastG) { bastG = vinst; bast = g; nasta = x; }
        }
        if (!bast) break;
        rader = (rader / bast.valda.size) * (bast.valda.size + 1);
        bast.valda.add(nasta.h.nr);
      }
      for (const g of legs) g.valda.forEach((nr) => sattIn(g.a, nr));
      for (const [k, b] of Object.entries(manuellt)) { if (b) v[k] = true; else delete v[k]; }
      return v;
    }
    for (const a of avd) {
      const sp = spikar.get(a.l.avd);
      if (sp && (lage !== 'stort' || antalSpik != null)) { sattIn(a, sp); continue; }
      a.o.filter((x) => x.g === 'A').forEach((x) => sattIn(a, x.h.nr));
      if (lage === 'mellan' || lage === 'stort') {
        const aAndel = a.o.filter((x) => x.g === 'A').reduce((t, x) => t + x.p, 0);
        if (lage === 'stort' || aAndel < 50) a.o.filter((x) => x.g === 'B').forEach((x) => sattIn(a, x.h.nr));
      }
      if (!a.o.some((x) => v[a.l.avd + ':' + x.h.nr]) && a.o[0]) sattIn(a, a.o[0].h.nr);
    }
    // Dina egna val gäller före budgeten: valda hästar räknas in, bortvalda hoppas över
    for (const [k, b] of Object.entries(manuellt)) { if (b) v[k] = true; else delete v[k]; }
    for (const [k, b] of Object.entries(manuellt)) { if (b) v[k] = true; else delete v[k]; }
    return v;
  }, [avd, lage, budget, pris, manuellt, spikar, antalSpik, kalla, extern, spelId]);

  const per = avd.map((a) => a.alla.filter((x) => val[a.l.avd + ':' + x.h.nr]));
  const tomma = avd.filter((a, i) => !per[i].length).map((a) => a.l.titel);
  const fulltRader = per.reduce((t, x) => t * Math.max(1, x.length), 1);
  const kanRed = kanFil(typ) && !['DD', 'LD'].includes(String(typ).toUpperCase());
  const poangFor = (k, g) => poangEgen[k] ?? poangG[g] ?? 0;
  // Högsta vinstklassens ungefärliga andel av omsättningen: spel med en vinstklass får hela återbetalningen
  const toppAndel = /^V[345]$/.test(String(typ).toUpperCase()) ? 0.65 : 0.4;
  const poangSpann = per.length && per.every((x) => x.length) ? per.reduce((t, x, i) => {
    const v = x.map((y) => poangFor(avd[i]?.l.avd + ':' + y.h.nr, y.g)); return [t[0] + Math.min(...v), t[1] + Math.max(...v)];
  }, [0, 0]) : null;
  const redRes = useMemo(() => {
    if (!red || !kanRed || tomma.length) return null;
    const tal = (v) => (v === '' || v == null ? null : Number(v));
    const ex = extern['experter' + spelId] || {};
    const utgPa = Object.values(utgang).some(Boolean);
    return reducera(per.map((x, i) => x.map((y) => ({ nr: y.h.nr, g: y.g, p: y.p, spelad: y.h.spelprocent ?? y.spelad ?? 0,
      exp: !!ex[avd[i]?.l.avd]?.rank.some((r) => r.nr === y.h.nr && r.plats), utg: !!utgang[avd[i]?.l.avd + ':' + y.h.nr],
      poang: poangFor(avd[i]?.l.avd + ':' + y.h.nr, y.g),
      c: y.p || (y.ch != null ? y.ch * 100 : null) || (Number(y.h.spelprocent) || 0) }))),
      { minA, maxC, spelMin: tal(spelMin), spelMax: tal(spelMax), minExp: minExp != null && Object.keys(ex).length ? minExp : null, utgang: utgPa,
        poangMin: tal(poangMin), poangMax: tal(poangMax), minUtd, utdFaktor: pris * toppAndel, autoMal, autoAntal: autoMal ? Math.floor(autoBudget / pris) : 0, felsteg });
  }, [red, kanRed, JSON.stringify(per.map((x) => x.map((y) => y.h.nr + y.g))), minA, maxC, spelMin, spelMax, felsteg, minExp, utgang, extern, spelId, poangG, poangEgen, poangMin, poangMax, minUtd, pris, autoMal, autoBudget]);
  const redOk = redRes && !redRes.fel;
  // Följ live: riktiga vinnare från ATG, eller de du fyllt i själv
  const vinnare = useMemo(() => {
    const m = {};
    for (const l of spel?.lopp || []) { const w = l.hastar.find((h) => h.resultat === '1'); if (w) m[l.avd] = { nr: w.nr, riktig: true }; }
    for (const [a, nr] of Object.entries(simVinn)) if (nr != null && !m[a]?.riktig) m[a] = { nr, riktig: false };
    return m;
  }, [spel, simVinn]);
  const live = useMemo(() => {
    const avgj = avd.map((a) => vinnare[a.l.avd]?.nr ?? null);
    const antal = avgj.filter((x) => x != null).length;
    if (!antal || !per.length) return { antal: 0 };
    let alla = 0, enFel = 0;
    if (red && redOk) {
      for (const r of redRes.rader) { const fel = r.reduce((t, nr, i) => t + (avgj[i] != null && avgj[i] !== nr ? 1 : 0), 0); if (fel === 0) alla++; else if (fel === 1) enFel++; }
    } else {
      const traff = per.map((x, i) => (avgj[i] == null ? x.length : x.some((y) => y.h.nr === avgj[i]) ? 1 : 0));
      const miss = per.map((x, i) => (avgj[i] == null ? 0 : x.length - traff[i]));
      alla = traff.reduce((t, v) => t * v, 1);
      enFel = miss.reduce((t, m, j) => t + m * traff.reduce((q, v, i) => (i === j ? q : q * v), 1), 0);
    }
    return { antal, alla, enFel, totalt: red && redOk ? redRes.rader.length : fulltRader };
  }, [vinnare, avd, per, red, redOk, redRes, fulltRader]);
  const antalKuponger = useMemo(() => (redOk && redRes.rader.length ? slaIhop(redRes.rader).length : null), [redRes]);
  const rader = redOk ? redRes.rader.length : fulltRader;
  const kostnad = rader * pris;
  const allaHarProcent = avd.length > 0 && avd.every((a) => a.o.some((x) => x.p));
  const traff = allaHarProcent ? per.reduce((t, x) => t * x.reduce((s, y) => s + y.p, 0) / 100, 1) : null;
  const systemText = avd.map((a, i) => `${a.l.avd}: ${per[i].map((x) => x.h.nr).sort((p, q) => p - q).join(' ') || '–'}`).join('  ·  ');
  useEffect(() => { setFilKlar(false); }, [systemText]);
  const vaxla = (k) => setManuellt((m) => ({ ...m, [k]: !val[k] }));

  // Spara systemet i omgångens anteckning, så att stream-läget kan visa det (tangent Y)
  const systemNyckel = JSON.stringify(per.map((x) => x.map((y) => y.h.nr)));
  useEffect(() => {
    if (!spelId || !ant || !avd.length) return;
    const t = setTimeout(async () => {
      const { data } = await supabase.from('anteckningar').select('meta').eq('game_id', spelId).maybeSingle();
      if (!data) return;
      const system = { typ, rader, kostnad, pris, val: Object.fromEntries(avd.map((a, i) => [a.l.avd, per[i].map((x) => x.h.nr).sort((p, q) => p - q)])), uppdaterad: new Date().toISOString() };
      await supabase.from('anteckningar').update({ meta: { ...(data.meta || {}), system } }).eq('game_id', spelId);
    }, 1200);
    return () => clearTimeout(t);
  }, [systemNyckel, spelId]);

  // Beloppsknappar för reducerat system, efter spelformens radpris (minst fem rader per knapp)
  const beloppVal = [10, 20, 50, 100, 200, 500, 1000].filter((n) => n >= pris * 5).slice(0, 6);
  const KALLOR_UI = [['egen', 'Min rankning', '★', 'Dina A, B och C från Omgång.'], ['varde', 'Värde', '↗', 'Lutar mot hästar som spelas lägre än deras chans.'], ['experter', 'Experterna', '“', 'Hästarna tipsen nämner mest.'], ['analys', 'Analysen', '◎', 'Rekbankens egen vinstchans.']];
  const kallaNu = KALLOR_UI.find((k) => k[0] === kalla) || KALLOR_UI[0];
  const storlekTxt = lage === 'budget' ? kr(budget) : { litet: 'Litet', mellan: 'Mellan', stort: 'Stort' }[lage];
  const antalSpikNu = per.filter((x) => x.length === 1).length;
  const spikTxt = antalSpik == null ? (antalSpikNu === 1 ? '1 spik' : antalSpikNu + ' spikar') + ' · auto' : antalSpik === 1 ? '1 spik' : antalSpik + ' spikar';
  const spelNu = (spelLista || []).find((x) => x.id === spelId);
  const borjaOm = () => { setLage('budget'); setBudget(300); setManuellt({}); setKalla('egen'); setAntalSpik(null); setRed(false); setMinA(null); setMaxC(null); setSpelMin(''); setSpelMax(''); setFelsteg(0); setMinExp(null); setUtgang({}); setPoangG({ A: 3, B: 2, C: 1 }); setPoangEgen({}); setPoangMin(''); setPoangMax(''); setMinUtd(null); setAutoMal(null); setAutoBudget(200); setKlar(false); setFlik('hastar'); setMeny(false); };
  const rensaVillkor = () => { setMinA(null); setMaxC(null); setSpelMin(''); setSpelMax(''); setFelsteg(0); setMinExp(null); setUtgang({}); setPoangEgen({}); setPoangMin(''); setPoangMax(''); setMinUtd(null); setAutoMal(null); setRed(false); setArk(null); if (flik !== 'live') setFlik('hastar'); };
  const VILLKOR = [
    ['abc', 'Antal A och C per rad', [minA != null && `minst ${minA} A`, maxC != null && `högst ${maxC} C`].filter(Boolean).join(', ')],
    ['utd', 'Minsta utdelning', minUtd != null ? minUtd.toLocaleString('sv-SE') + ' kr' : ''],
    ['spel', 'Spelprocent per rad', spelMin !== '' || spelMax !== '' ? `${spelMin || 0}–${spelMax || '∞'} %` : ''],
    ['utg', 'Utgångar', Object.values(utgang).filter(Boolean).length ? Object.values(utgang).filter(Boolean).length + ' hästar' : ''],
    ['poang', 'Poäng per häst', poangMin !== '' || poangMax !== '' ? `${poangMin || 0}–${poangMax || '∞'} poäng` : ''],
    ['exp', 'Experternas hästar', minExp != null ? `minst ${minExp}` : ''],
    ['fel', 'Får bryta villkoren', felsteg ? felsteg + (felsteg > 1 ? ' gånger' : ' gång') : '']
  ];
  const dagVal = (
    <>
        {date && <div className="sb-dag">
          <button type="button" aria-label="Föregående dag" onClick={() => setDate(flyttaDag(date, -1))}>‹</button>
          <b>{dagRubrik(date)}</b>
          <button type="button" aria-label="Nästa dag" onClick={() => setDate(flyttaDag(date, 1))}>›</button>
          {date !== idag() && <button type="button" className="sb-idag" onClick={() => setDate(idag())}>Idag</button>}
        </div>}
        {spelLista && spelLista.length > 0 ? <div className="spel-rad"><SpelKort spelLista={spelLista} spelId={spelId} onValj={(id) => { setSpelId(id); if (ark === 'spel') setArk(null); }} /></div>
          : spelLista && <p className="muted">Inga spel den här dagen.</p>}
    </>
  );
  const kallaVal = (
    <>
      <div className="bs-kallor">{KALLOR_UI.map(([k, t, ik, txt]) => (
        <button key={k} type="button" className={'bs-kalla' + (kalla === k ? ' on' : '')} onClick={() => { setKalla(k); setManuellt({}); }}>
          <span className="bs-ik">{ik}</span><span><b>{t}</b><small>{txt}</small></span>
        </button>
      ))}</div>
        <p className="muted sb-forkl">
          {kalla === 'egen' && 'Dina A, B och C från Omgång. Har du satt egna procent används de, annars analysens vinstchans för spikarna.'}
          {kalla === 'varde' && 'Väljer hästar efter chans, men lutar mot dem som V-spelarna undervärderar. Det är V-procenten som styr utdelningen. Hästar som spelas mer än en och en halv gånger deras chans tas inte med. I ett test på 1 485 omgångar 2019–2023 gav det mer tillbaka än att bara välja efter chans, men ingen vinst är garanterad.'}
          {kalla === 'experter' && 'De hästar som tipsen på nätet nämner mest. Spik är bäst, sedan drag och skräll.'}
          {kalla === 'analys' && 'Rekbankens egen vinstchans för varje häst. Störst chans blir A.'}
          {kalla !== 'egen' && !extern[(kalla === 'varde' ? 'analys' : kalla) + spelId] && ' Hämtar …'}
          {kalla === 'experter' && extern[kalla + spelId] && !Object.keys(extern[kalla + spelId]).length && ' Inga tips hittades för den här omgången än.'}
        </p>
        {(kalla === 'analys' || kalla === 'varde') && spel?.lopp?.some((l) => l.land && l.land !== 'SE') && (
          <div className="sb-tom sb-varning"><b>Utländskt lopp.</b> Analysen bygger på hästarnas tidigare starter, och för utländska hästar har Rekbanken bara de lopp som ATG har sänt. Därför är analysen osäkrare här, särskilt tidigt på dagen innan oddsen satt sig. Experterna eller din egen rankning är ofta bättre att utgå från.</div>
        )}
        {kalla === 'egen' && avd.length > 0 && avd.every((a) => !a.o.length) && (
          <div className="sb-tom">Du har inte rankat den här omgången. Ranka hästarna på Omgång, eller låt <button type="button" onClick={() => setKalla('analys')}>analysen</button> eller <button type="button" onClick={() => setKalla('experter')}>experterna</button> välja.</div>
        )}
    </>
  );
  // Rutnätet: låser draget till en riktning. Skrollar man uppåt eller nedåt glider rutnätet inte i sidled.
  useEffect(() => {
    let el = null, start = null, last = '';
    const ner = (e) => { el = e.target.closest?.('.rn-skroll'); if (!el || e.touches.length !== 1) { el = null; return; } start = { x: e.touches[0].clientX, y: e.touches[0].clientY }; last = ''; };
    const flytt = (e) => {
      if (!el || !start || last) return;
      const dx = Math.abs(e.touches[0].clientX - start.x), dy = Math.abs(e.touches[0].clientY - start.y);
      if (dx + dy < 8) return;
      last = dy > dx ? 'y' : 'x';
      if (last === 'y') el.style.overflowX = 'hidden';
    };
    const upp = () => { if (el) el.style.overflowX = ''; el = null; start = null; };
    document.addEventListener('touchstart', ner, { passive: true });
    document.addEventListener('touchmove', flytt, { passive: true });
    document.addEventListener('touchend', upp, { passive: true });
    document.addEventListener('touchcancel', upp, { passive: true });
    return () => { document.removeEventListener('touchstart', ner); document.removeEventListener('touchmove', flytt); document.removeEventListener('touchend', upp); document.removeEventListener('touchcancel', upp); };
  }, []);

  // Reducerat system: du anger vad du vill betala, ramen blir ungefär tio gånger så stor
  const redBudgetVal = (
            <div className="card sb-inst" style={{ marginTop: 10 }}>
              <div className="sb-rad"><span className="sb-l">Vad vill du betala?<Info t="Det här är vad systemet kostar. Rekbanken väljer först ut ett stort system, ungefär tio gånger din budget, och plockar sedan ut de rader som har störst chans att gå in tills budgeten är slut." /></span>
                <div className="steg rn-utd">{beloppVal.map((n) => <button key={n} type="button" className={autoBudget === n ? 'on' : ''} onClick={() => { setAutoBudget(n); setBudget(n * 10); }}>{n.toLocaleString('sv-SE')} kr</button>)}</div>
                <label className="bs-eget">Eget belopp
                  <input type="number" inputMode="decimal" min={pris} step="any" placeholder={`minst ${kr(pris)}`} value={beloppVal.includes(autoBudget) ? '' : autoBudget}
                    onChange={(e) => { const n = Math.max(pris, Number(String(e.target.value).replace(',', '.')) || 0); setAutoBudget(n); setBudget(Math.max(n * 10, pris)); }} /> kr
                </label>
              </div>
              <small className="muted">Lägsta insats hos ATG är en rad, {kr(pris)} i {typ}. Ett reducerat system behöver några rader för att fylla sin funktion, så de minsta knapparna är anpassade efter radpriset.</small>
              <small className="muted">Du kan finjustera reduceringen med egna villkor efteråt, under Reducera.</small>
            </div>
  );
  const storlekVal = <div className="card sb-inst">
          <div className="sb-rad"><span className="sb-l">Storlek<Info t="Litet: i stort sett bara A-hästarna. Mellan: A och de starkaste B. Stort: A och alla B. Efter budget: Rekbanken lägger till den häst som ökar systemets chans mest per krona, tills budgeten är slut. Chansen är din procent, annars analysens, annars spelprocenten. Det ger det starkaste systemet för pengarna." /></span>
            <div className="segment sb-seg">{[['litet', 'Litet'], ['mellan', 'Mellan'], ['stort', 'Stort'], ['budget', 'Efter budget']].map(([k, t]) => <button key={k} className={lage === k ? 'on' : ''} onClick={() => setLage(k)}>{t}</button>)}</div>
          </div>
          {lage === 'budget' && (
            <div className="sb-rad"><span className="sb-l">Budget<Info t="Högsta kostnad för systemet. Hästar läggs till så länge det ryms, i den ordning som ger mest chans per krona. En avdelning där Rekbanken inte lägger till någon fler häst blir en spik." /></span>
              <div className="sb-budget"><input type="range" min={50} max={2000} step={25} value={budget} onChange={(e) => setBudget(Number(e.target.value))} /><b>{budget} kr</b></div>
            </div>
          )}
</div>;
  const spikVal = <div className="card sb-inst">
          <div className="sb-rad"><span className="sb-l">Spikar<Info t="En spik är en avdelning med bara en häst. Auto: med Efter budget blir en avdelning spik när det inte lönar sig att gardera den. Med de andra storlekarna spikas en ensam A-häst som är tydligt starkast. 0: ingen spik, minst två hästar i varje avdelning. 1–4: så många spikar, i de avdelningar där bästa hästen är mest självklar." /></span>
            <div className="steg sb-steg-knappar">{[null, 0, 1, 2, 3, 4].filter((x) => x == null || x <= avd.length).map((x) => <button key={String(x)} type="button" className={antalSpik === x ? 'on' : ''} onClick={() => { setAntalSpik(x); setManuellt({}); }}>{x == null ? 'Auto' : x}</button>)}</div>
          </div>
</div>;

  return (
    <main style={{ maxWidth: 1340 }} className="bs">
      {klar ? (
        <button type="button" className="tillbaka-lank" onClick={() => { setKlar(false); window.scrollTo(0, 0); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Tillbaka
        </button>
      ) : <Tillbaka />}
      {!klar ? (
        <div className="bs-start">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginTop: 8 }}>
            <div><div className="eyebrow">System</div><h1 style={{ margin: '2px 0 0' }}>Bygg system</h1></div>
            <Nedrakning start={spelNu?.start || spel?.lopp?.[0]?.start} />
          </div>
          <p className="muted bs-fraga">Vilket spel, och vad ska systemet bygga på?</p>
          <div className="bs-lbl">Spel</div>
          {dagVal}
          <div className="bs-lbl">Bygg på<Info t="Var startförslaget kommer ifrån: vilka hästar som blir A, B och C och därmed vilka som väljs från början. Du kan alltid ändra hästarna fritt sedan." /></div>
          {kallaVal}
          <div className="bs-lbl">Typ av system<Info t="Vanligt system: alla kombinationer av hästarna du väljer, på en kupong. Reducerat system: Rekbanken väljer först ut många hästar och spelar sedan bara de rader som har störst chans att gå in, så att det ryms i din budget. Då blir det många kuponger med olika kombinationer i stället för en." /></div>
          <div className="segment sb-seg bs-full">
            <button type="button" className={!red ? 'on' : ''} onClick={() => { setRed(false); setAutoMal(null); }}>Vanligt system</button>
            <button type="button" className={red ? 'on' : ''} onClick={() => { setRed(true); setAutoMal(autoMal || 'chans'); setLage('budget'); setBudget((autoBudget || 200) * 10); }}>Reducerat system</button>
          </div>
          {red ? redBudgetVal : (
            <>
              <div className="bs-lbl">Storlek<Info t="Hur många av förslagets hästar som tas med, och alltså vad systemet kostar." /></div>
              {storlekVal}
            </>
          )}
          <div style={{ height: 10 }} />
          {spikVal}
          <button type="button" className="bs-nasta" disabled={!spelId} onClick={() => { setKlar(true); window.scrollTo(0, 0); }}>Visa systemet →</button>
        </div>
      ) : (
        <>
          <div className="bs-topp">
            <button type="button" className="bs-spelpill" onClick={() => setArk('spel')}>{typ}{spelNu?.bana ? ' · ' + spelNu.bana : spel?.bana ? ' · ' + spel.bana : ''} <span aria-hidden>▾</span></button>
            <Nedrakning start={spelNu?.start || spel?.lopp?.[0]?.start} />
          </div>
          <div className="bs-chips">
            <button type="button" className="bs-chip" onClick={() => setArk('kalla')}><span>{kallaNu[2]}</span> {kallaNu[1]}</button>
            <button type="button" className="bs-chip" onClick={() => setArk('storlek')}>{red ? kr(autoBudget) : storlekTxt}</button>
            <button type="button" className="bs-chip" onClick={() => setArk('spik')}>{spikTxt}</button>
            {kanRed && <button type="button" className={'bs-chip' + (red ? ' orange' : ' ljus')} onClick={() => { setRed(true); setArk('red'); }}>{red ? `Reducerat · ${rader.toLocaleString('sv-SE')} rader` : '+ Reducera'}</button>}
            <button type="button" className={'bs-chip ljus' + (flik === 'live' ? ' on' : '')} onClick={() => setFlik(flik === 'live' ? 'hastar' : 'live')}>Följ live{live.antal > 0 ? ` · ${live.antal}/${avd.length}` : ''}</button>
            <div className="bs-menyw">
              <button type="button" className="bs-chip ljus bs-prick" aria-label="Fler val" onClick={() => setMeny((m) => !m)}>⋯</button>
              {meny && <div className="bs-meny" onClick={() => setMeny(false)}>
                <button type="button" onClick={() => bytVy(vy === 'rutnat' ? 'kort' : 'rutnat')}>{vy === 'rutnat' ? 'Visa som kort' : 'Visa som rutnät'}</button>
                <button type="button" onClick={() => { setKlar(false); window.scrollTo(0, 0); }}>Ändra spel och grund</button>
                <button type="button" className="fara" onClick={borjaOm}>Börja om med det här spelet</button>
              </div>}
            </div>
          </div>
          {(kalla === 'analys' || kalla === 'varde') && spel?.lopp?.some((l) => l.land && l.land !== 'SE') && (
          <div className="sb-tom sb-varning"><b>Utländskt lopp.</b> Analysen bygger på hästarnas tidigare starter, och för utländska hästar har Rekbanken bara de lopp som ATG har sänt. Därför är analysen osäkrare här, särskilt tidigt på dagen innan oddsen satt sig. Experterna eller din egen rankning är ofta bättre att utgå från.</div>
        )}
          {kalla === 'egen' && avd.length > 0 && avd.every((a) => !a.o.length) && (
          <div className="sb-tom">Du har inte rankat den här omgången. Ranka hästarna på Omgång, eller låt <button type="button" onClick={() => setKalla('analys')}>analysen</button> eller <button type="button" onClick={() => setKalla('experter')}>experterna</button> välja.</div>
        )}
      {tomma.length > 0 && !(kalla === 'egen' && avd.every((a) => !a.o.length)) && <div className="msg err" style={{ marginTop: 12 }}>Ingen häst vald i {tomma.join(', ')}. Systemet är inte komplett förrän alla avdelningar har minst en häst.</div>}
          {flik === 'live' && (
            <div className="card rn-panel bs-lage">
                <div className="red-v"><div className="red-l">Följ systemet live<Info t="Visar hur ditt system står sig medan loppen avgörs. Rader med alla rätt hittills: rader där varje avgjord avdelning har rätt vinnare. Rader med ett fel: rader som missat exakt en vinnare, vilket ofta ger utdelning på lägre vinstklasser. Riktiga vinnare hämtas från ATG. Du kan också trycka på hästar för att testa påhittade vinnare, de räknas bara här." /></div>
                  {live.antal > 0 ? (
                    <div className="rn-live">
                      <div><small>Avgjorda avdelningar</small><b>{live.antal} av {avd.length}</b></div>
                      <div className={live.alla > 0 ? 'bra' : 'slut'}><small>Rader med alla rätt hittills</small><b>{live.alla.toLocaleString('sv-SE')} av {live.totalt.toLocaleString('sv-SE')}</b></div>
                      <div><small>Rader med ett fel</small><b>{live.enFel.toLocaleString('sv-SE')}</b></div>
                    </div>
                  ) : <small className="muted">Inga lopp är avgjorda än.</small>}
                  <small className="muted">Vinnarna fylls i av sig själv när loppen är klara. Du kan också trycka på en häst i rutnätet för att låtsas att den vinner och se hur systemet står sig.{Object.keys(simVinn).length > 0 && <> <button type="button" className="utg-rensa" onClick={() => setSimVinn({})}>Rensa dina vinnare</button></>}</small>
                </div>
              <button type="button" className="bs-klar" onClick={() => setFlik('hastar')}>Klar</button>
            </div>
          )}
          {red && (flik === 'utg' || flik === 'poang') && (
            <div className="bs-band">{flik === 'utg' ? 'Tryck på hästar för att markera dem som utgång. Minst en av dem måste vinna.' : 'Tryck på en häst för att ändra dess poäng (0–5).'}<button type="button" onClick={() => { setFlik('hastar'); setArk('red'); }}>Klar</button></div>
          )}
          {redRes?.fel && <div className="msg err" style={{ marginTop: 10 }}>{redRes.fel}</div>}
          {redOk && rader === 0 && <div className="msg err" style={{ marginTop: 10 }}>Villkoren tar bort alla rader. Lätta på något villkor.</div>}

          {ark && (
            <div className="bs-dim" onClick={() => setArk(null)}>
              <div className="bs-ark" role="dialog" onClick={(e) => e.stopPropagation()}>
                <div className="bs-grepp" />
                <div className="bs-arkhuvud"><h2>{{ spel: 'Byt spel', kalla: 'Bygg på', storlek: red ? 'Vad vill du betala?' : 'Storlek', spik: 'Spikar', red: 'Reducera' }[ark]}</h2><button type="button" onClick={() => setArk(null)}>Klar</button></div>
                {ark === 'spel' && dagVal}
                {ark === 'kalla' && kallaVal}
                {ark === 'storlek' && (red ? redBudgetVal : storlekVal)}
                {ark === 'spik' && spikVal}
                {ark === 'red' && (
                  <>
                    <p className="muted" style={{ margin: '0 0 10px' }}>Ett reducerat system spelar färre rader men behåller de bästa. Välj villkor nedan, så tas raderna som inte klarar dem bort.</p>
                    <div className="bs-fore">
                      <div><small>Utan villkor</small><b>{fulltRader.toLocaleString('sv-SE')} rader</b></div>
                      <span>→</span>
                      <div><small>Med villkor</small><b>{rader.toLocaleString('sv-SE')} rader</b></div>
                      <div><small>Behåller chansen</small><b>{redRes?.andelChans != null ? Math.round(redRes.andelChans * 100) + ' %' : '–'}</b></div>
                    </div>
                    <div className="bs-lbl">Låt Rekbanken välja<Info t="Rekbanken räknar ut varje rads chans att gå in genom att multiplicera hästarnas vinstchans (dina procent, annars analysens, annars spelprocenten). Mest chans: tar raderna med störst chans tills budgeten är slut. Mest värde: tar också de mest sannolika raderna, men föredrar rader som är underspelade i V-potten och därför betalar mer. Andra villkor gäller först." /></div>
                    <div className="segment sb-seg bs-full">{[[null, 'Av'], ['chans', 'Mest chans'], ['varde', 'Mest värde']].map(([k, t]) => <button key={String(k)} type="button" className={autoMal === k ? 'on' : ''} onClick={() => setAutoMal(k)}>{t}</button>)}</div>
                    {autoMal && <>
                      <div className="steg rn-utd" style={{ marginTop: 10 }}>{[...new Set([...beloppVal, 2000])].map((n) => <button key={n} type="button" className={autoBudget === n ? 'on' : ''} onClick={() => setAutoBudget(n)}>{n.toLocaleString('sv-SE')} kr</button>)}</div>
                      <small className="muted">Högst {Math.floor(autoBudget / pris).toLocaleString('sv-SE')} rader av de {fulltRader.toLocaleString('sv-SE')} i ramen.</small>
                    </>}
                    <div className="bs-lbl">Egna villkor</div>
                    <div className="bs-villkor">{VILLKOR.map(([k, t, v]) => (
                      <div key={k} className={'bs-vr' + (redOpen === k ? ' oppen' : '')}>
                        <button type="button" className="bs-vrknapp" onClick={() => setRedOpen(redOpen === k ? null : k)}><span>{t}</span>{v ? <b>{v}</b> : <i>Lägg till</i>}</button>
                        {redOpen === k && <div className="bs-vrinnehall">
                {redOpen === 'utg' && (vy === 'rutnat'
                  ? <div className="red-v"><div className="red-l">Utgång: minst en av dessa ska vinna<Info t="Markera hästar, till exempel dina skrällar eller de du tror allra mest på. Varje rad måste ha med minst en av dem, annars tas raden bort. Bra när du tror att minst en av några osäkra hästar vinner men inte vet vilken." /></div><button type="button" className="bs-markera" onClick={() => { setFlik('utg'); setArk(null); }}>Markera i rutnätet</button><small className="muted">Till exempel dina skrällar. Rader där ingen av dem vinner tas bort.{Object.values(utgang).some(Boolean) && <> <button type="button" className="utg-rensa" onClick={() => setUtgang({})}>Rensa</button></>}</small></div>
                  : <div className="red-v"><div className="red-l">Utgång: minst en av dessa ska vinna<Info t="Markera hästar, till exempel dina skrällar eller de du tror allra mest på. Varje rad måste ha med minst en av dem, annars tas raden bort. Bra när du tror att minst en av några osäkra hästar vinner men inte vet vilken." /></div>
                  <div className="utg-lista">{per.map((x, i) => x.length > 1 && (
                    <div key={i} className="utg-avd"><span>{avd[i]?.l.avd}</span>{x.map((y) => { const k = avd[i].l.avd + ':' + y.h.nr; return <button key={k} type="button" className={utgang[k] ? 'on' : ''} onClick={() => setUtgang((u) => ({ ...u, [k]: !u[k] }))} title={y.h.name}>{y.h.nr}</button>; })}</div>
                  ))}</div>
                  <small className="muted">Markera till exempel dina skrällar. Rader där ingen av dem vinner tas bort.{Object.values(utgang).some(Boolean) && <> <button type="button" className="utg-rensa" onClick={() => setUtgang({})}>Rensa</button></>}</small></div>)}
                {redOpen === 'abc' && <div className="rn-par"><div className="red-v"><div className="red-l">Minst A-hästar per rad<Info t="Varje rad måste innehålla minst så många A-hästar. Tar bort rader där för många av dina favoriter förlorar samtidigt." /></div>
                  <div className="steg">{[null, 1, 2, 3, 4, 5, 6, 7, 8].filter((x) => x == null || x <= avd.length).map((x) => <button key={String(x)} className={minA === x ? 'on' : ''} onClick={() => setMinA(x)}>{x == null ? 'Av' : x}</button>)}</div></div>
                <div className="red-v"><div className="red-l">Högst C-hästar per rad<Info t="En rad får innehålla högst så många C-hästar. Tar bort rader med många skrällar samtidigt, som sällan går in." /></div>
                  <div className="steg">{[0, 1, 2, 3, null].map((x) => <button key={String(x)} className={maxC === x ? 'on' : ''} onClick={() => setMaxC(x)}>{x == null ? 'Av' : x}</button>)}</div></div></div>}
                {redOpen === 'spel' && <div className="red-v"><div className="red-l">Summa spelprocent per rad<Info t="Lägger ihop hur mycket varje häst på raden är spelad. Högst tar bort raderna med bara favoriter, som betalar lite. Lägst tar bort rader med så många skrällar att de nästan aldrig går in." /></div>
                  <div className="red-tal"><input inputMode="numeric" placeholder="lägst" value={spelMin} onChange={(e) => setSpelMin(e.target.value.replace(/\D/g, ''))} /><span>–</span><input inputMode="numeric" placeholder="högst" value={spelMax} onChange={(e) => setSpelMax(e.target.value.replace(/\D/g, ''))} /><span>%</span></div>
                  <small className="muted">Högst tar bort de rena favoritraderna, lägst de mest osannolika skrällraderna.</small></div>}
                {redOpen === 'auto' && (
                  <div className="red-v"><div className="red-l">Låt Rekbanken välja raderna<Info t="Rekbanken räknar ut varje rads chans att gå in genom att multiplicera hästarnas vinstchans (dina procent, annars analysens, annars spelprocenten). Mest chans: tar raderna med störst chans tills budgeten är slut, för bästa möjligheten till alla rätt. Mest värde: tar raderna som är mest underspelade i V-potten, alltså där hästarnas chans är högst jämfört med V-procenten. Skrällar justeras ner, eftersom de enligt arkivet vinner mer sällan än oddset säger. Andra villkor du satt gäller först, sedan väljs de bästa raderna bland dem som är kvar." /></div>
                    <div className="steg rn-utd">{[[null, 'Av'], ['chans', 'Mest chans'], ['varde', 'Mest värde']].map(([k, t]) => <button key={String(k)} type="button" className={autoMal === k ? 'on' : ''} onClick={() => setAutoMal(k)}>{t}</button>)}</div>
                    {autoMal && <>
                      <div className="red-l" style={{ marginTop: 12 }}>Budget</div>
                      <div className="steg rn-utd">{[50, 100, 200, 300, 500, 1000, 2000].map((n) => <button key={n} type="button" className={autoBudget === n ? 'on' : ''} onClick={() => setAutoBudget(n)}>{n.toLocaleString('sv-SE')} kr</button>)}</div>
                      <small className="muted">Ger högst {Math.floor(autoBudget / pris).toLocaleString('sv-SE')} rader av de {fulltRader.toLocaleString('sv-SE')} i ramen. Ta med fler hästar i rutnätet så har Rekbanken fler rader att välja bland.</small>
                    </>}
                  </div>
                )}
                {redOpen === 'poang' && (
                  <div className="red-v"><div className="red-l">Poäng per häst<Info t="Ge A, B och C poäng, till exempel 3, 2 och 1, och bestäm vilken summa en rad ska ha. Det fungerar som ABC men är mer flexibelt: en rad med en skräll kan väga upp en annan med bara favoriter. Tryck på en häst i rutnätet för att ge just den egna poäng." /></div>
                    <div className="rn-par">{['A', 'B', 'C'].map((g) => (
                      <div key={g} className="rn-poang"><span className={'rn-g g' + g}>{g}</span>
                        <div className="steg">{[0, 1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={poangG[g] === n ? 'on' : ''} onClick={() => setPoangG((p) => ({ ...p, [g]: n }))}>{n}</button>)}</div></div>
                    ))}</div>
                    <div className="red-l" style={{ marginTop: 12 }}>Radens summa ska vara</div>
                    <div className="red-tal"><input inputMode="numeric" placeholder="lägst" value={poangMin} onChange={(e) => setPoangMin(e.target.value.replace(/\D/g, ''))} /><span>–</span><input inputMode="numeric" placeholder="högst" value={poangMax} onChange={(e) => setPoangMax(e.target.value.replace(/\D/g, ''))} /><span>poäng</span></div>
                    <small className="muted">{poangSpann ? `Med hästarna du valt kan en rad få ${poangSpann[0]}–${poangSpann[1]} poäng. ` : ''}{vy === 'rutnat' && <button type="button" className="bs-markera" onClick={() => { setFlik('poang'); setArk(null); }}>Ge hästar egna poäng i rutnätet</button>}{Object.keys(poangEgen).length > 0 && <> <button type="button" className="utg-rensa" onClick={() => setPoangEgen({})}>Återställ egna poäng</button></>}</small>
                  </div>
                )}
                {redOpen === 'utd' && (
                  <div className="red-v"><div className="red-l">Minsta utdelning per rad<Info t="Tar bort rader som skulle betala mindre än gränsen om de gick in. Utdelningen uppskattas från spelprocenten: ju fler som spelar en rad, desto mindre betalar den. Det är en ungefärlig siffra som blir säkrare närmare spelstopp." /></div>
                    <div className="steg rn-utd">{[null, 100, 250, 500, 1000, 2500, 5000].map((n) => <button key={String(n)} type="button" className={minUtd === n ? 'on' : ''} onClick={() => setMinUtd(n)}>{n == null ? 'Av' : n.toLocaleString('sv-SE') + ' kr'}</button>)}</div>
                    <small className="muted">Tar bort rader som skulle betala mindre än så här om de gick in, oftast de rena favoritraderna. Utdelningen är en uppskattning från spelprocenten och blir säkrare närmare spelstopp.</small>
                  </div>
                )}
                {redOpen === 'exp' && <div className="red-v"><div className="red-l">Minst av experternas hästar per rad<Info t="Varje rad måste innehålla minst så många hästar som tipsen på nätet nämner. Bra om du vill bygga på din egen rankning men ändå inte gå helt emot experterna." /></div>
                  <div className="steg">{[null, 1, 2, 3, 4].filter((x) => x == null || x <= avd.length).map((x) => <button key={String(x)} className={minExp === x ? 'on' : ''} onClick={() => setMinExp(x)}>{x == null ? 'Av' : x}</button>)}</div>
                  {minExp != null && extern['experter' + spelId] && !Object.keys(extern['experter' + spelId]).length && <small className="muted">Inga tips hittades för omgången, så villkoret används inte.</small>}
                  {minExp == null && <small className="muted">Hästar som tipsen på nätet nämner.</small>}</div>}
                {redOpen === 'fel' &&                 <div className="red-v rn-fel"><div className="red-l">Får bryta villkoren<Info t="Hur många villkor en rad får bryta och ändå vara kvar. Aldrig: raden måste klara alla villkor. 1 gång: raden får missa ett villkor. Det gör systemet större men mer förlåtande när en sak inte går som du tänkt." /></div>
                  <div className="steg">{[0, 1, 2].map((x) => <button key={x} className={felsteg === x ? 'on' : ''} onClick={() => setFelsteg(x)}>{x === 0 ? 'Aldrig' : x + ' gång' + (x > 1 ? 'er' : '')}</button>)}</div></div>}
                        </div>}
                      </div>
                    ))}</div>
                    <div className="bs-arkfot">
                      <button type="button" className="bs-sek" onClick={rensaVillkor}>Ta bort reduceringen</button>
                      <button type="button" className="bs-prim" onClick={() => setArk(null)}>Visa {rader.toLocaleString('sv-SE')} rader</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

      {vy === 'rutnat' ? (
        <div className="rn-skroll">
          <div className="rn-grid">
            {avd.map((a) => {
              const lista = [...a.alla].sort((p, q) => (Number(q.h.spelprocent) || 0) - (Number(p.h.spelprocent) || 0));
              const syns = visaAlla[a.l.avd] ? lista : lista.filter((x) => (Number(x.h.spelprocent) || 0) >= 1 || val[a.l.avd + ':' + x.h.nr] || x.g);
              const dolda = lista.length - syns.length;
              const n = lista.filter((x) => val[a.l.avd + ':' + x.h.nr]).length;
              return (
                <div key={a.l.avd} className="rn-rad">
                  <div className="rn-avd"><b>{a.l.titel}</b><small>{n} {n === 1 ? 'häst' : 'hästar'}</small>{n === 1 && <em>Spik</em>}{a.utanTips && <small title="Inga tips för avdelningen">efter spel-%</small>}{a.utanAnalys && <small title="Analysen saknar odds">efter spel-%</small>}</div>
                  <div className="rn-celler">
                    {syns.map((x) => {
                      const k = a.l.avd + ':' + x.h.nr, pa = !!val[k], u = !!utgang[k];
                      const sk = x.h.skor, barf = sk && sk.fram === false && sk.bak === false ? 'barfota' : sk?.fram === false ? 'barfota fram' : sk?.bak === false ? 'barfota bak' : null;
                      return (
                        <button key={k} type="button" className={'rn-c g' + (x.g || '-') + (pa ? ' on' : '') + (u ? ' utg' : '') + (vinnare[a.l.avd]?.nr === x.h.nr ? ' vann' : vinnare[a.l.avd] ? ' forlorat' : '')}
                          onClick={() => (flik === 'live' ? (vinnare[a.l.avd]?.riktig ? null : setSimVinn((m) => ({ ...m, [a.l.avd]: m[a.l.avd] === x.h.nr ? null : x.h.nr }))) : red && flik === 'utg' ? setUtgang((m) => ({ ...m, [k]: !m[k] })) : red && flik === 'poang' ? setPoangEgen((m) => ({ ...m, [k]: (poangFor(k, x.g) + 1) % 6 })) : vaxla(k))}>
                          <span className="rn-c1"><span>{x.h.spelprocent != null ? fmtProcent(x.h.spelprocent) : '–'}</span>{x.g && <i className="rn-g">{x.g}</i>}</span>
                          <span className="rn-c2"><b>{x.h.nr}</b><span>{x.h.name}</span></span>
                          <span className="rn-c3">{barf && <i className={'rn-sko' + (sk.bytt_fram || sk.bytt_bak ? ' bytt' : '')}>{barf}</i>}{vinnare[a.l.avd]?.nr === x.h.nr && <i className="rn-vann">{vinnare[a.l.avd].riktig ? 'Vann' : 'Vinner?'}</i>}{u && <i className="rn-u">utgång</i>}{red && flik === 'poang' && <i className={'rn-po' + (poangEgen[k] != null ? ' egen' : '')}>{poangFor(k, x.g)} p</i>}{x.p ? <i className="rn-p">{kalla === 'experter' ? 'tips' : kalla === 'analys' ? 'analys' : 'din'} {x.p} %</i> : null}</span>
                        </button>
                      );
                    })}
                    {dolda > 0 && <button type="button" className="rn-fler" onClick={() => setVisaAlla((v) => ({ ...v, [a.l.avd]: true }))}>+ {dolda} till</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 14 }}>
        {avd.map((a, i) => (
          <section key={a.l.avd} className="card" style={{ overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#16352a', color: '#fff' }}>
              <b style={{ fontSize: 17 }}>{a.l.titel}</b>
              <span style={{ fontSize: 12, color: '#c9d6cf', flex: 1 }}>{a.l.distans} m · {a.l.startmetod}</span>
              <span style={{ background: per[i].length === 1 ? '#e8833a' : 'rgba(255,255,255,.15)', borderRadius: 10, padding: '2px 9px', fontSize: 12, fontWeight: 800 }}>{per[i].length === 1 ? 'Spik' : `${per[i].length} hästar`}</span>
            </div>
            {a.utanAnalys && <div className="muted" style={{ padding: '8px 12px', fontSize: 12.5, background: '#fdf6ec' }}>Analysen behöver riktiga odds, och de finns inte än. Hästarna är ordnade efter spelprocenten tills vidare.</div>}
            {a.utanTips && <div className="muted" style={{ padding: '8px 12px', fontSize: 12.5, background: '#fdf6ec' }}>Inga tips för avdelningen. Hästarna är ordnade efter spelprocenten.</div>}
            {!a.o.length && <div className="muted" style={{ padding: '10px 12px', fontSize: 13, background: '#fdf6ec' }}>{kalla === 'experter' ? 'Inga tips för avdelningen. Tryck på hästarna du vill ha med.' : kalla === 'analys' ? 'Ingen analys för avdelningen än. Tryck på hästarna du vill ha med.' : 'Ingen rankning i avdelningen. Tryck på hästarna du vill ha med, eller ranka på Omgång.'}</div>}
            {a.alla.map((x, j) => {
              const k = a.l.avd + ':' + x.h.nr, pa = !!val[k];
              const forstaOvr = x.g === '' && a.o.length > 0 && j === a.o.length;
              return (
                <div key={k}>{forstaOvr && <div className="muted" style={{ padding: '6px 12px 4px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', borderTop: '1px solid #f1efe8' }}>Ej rankade</div>}
                <button onClick={() => vaxla(k)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', border: 0, borderTop: '1px solid #f1efe8', background: pa ? '#fff' : '#faf9f6', font: 'inherit', cursor: 'pointer', textAlign: 'left', opacity: pa ? 1 : 0.55 }}>
                  <span style={{ width: 20, height: 20, borderRadius: 5, border: `2px solid ${GF[x.g]}`, background: pa ? GF[x.g] : '#fff', color: '#fff', fontSize: 13, display: 'grid', placeItems: 'center', flex: 'none' }}>{pa ? '✓' : ''}</span>
                  <span style={{ fontSize: 11, fontWeight: 800, color: GF[x.g], width: 12 }}>{x.g}</span>
                  <b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.h.nr} {x.h.name}</b>
                  <span className="muted" style={{ fontSize: 12 }}>{kalla === 'varde' && x.g ? `${x.p} mot ${Math.round(x.vp || 0)} %` : x.p ? x.p + ' %' : x.g && x.ch != null ? `analys ${Math.round(x.ch * 100)} %` : x.g === '' && x.spelad != null ? `spelad ${fmtProcent(x.spelad)}` : ''}</span>
                </button></div>
              );
            })}
          </section>
        ))}
      </div>
      )}
      {vy === 'rutnat' && <p className="muted rn-hjalp">{flik === 'live' ? 'Tryck på en häst för att låtsas att den vinner.' : red && flik === 'utg' ? 'Tryck på hästar för att markera dem som utgång.' : red && flik === 'poang' ? 'Tryck på en häst för att ändra dess poäng (0–5).' : 'Tryck i en ruta för att ta med eller ta bort hästen. Hästarna står i ordning efter spelprocent.'} Linjen under visar A, B eller C.</p>}

      <div className="rn-summa">
        <div><small>{red && redOk ? 'Ram' : 'Rader'}<Info t="Ram: alla kombinationer av de hästar du valt, det fulla systemet. Utan reducering är det också antalet rader du spelar." /></small><b>{fulltRader.toLocaleString('sv-SE')}</b></div>
        {red && redOk && antalKuponger != null && <div><small>Kuponger i filen<Info t="Så många kuponger ATG-filen får. Raderna slås ihop till små garderingar, och varje rad finns i exakt en kupong, så priset blir detsamma som för raderna." /></small><b>{antalKuponger.toLocaleString('sv-SE')}</b>{MAX_SYSTEM[typ] && antalKuponger > MAX_SYSTEM[typ] && <small style={{ color: '#ffb4a8', opacity: 1 }}>ATG tillåter högst {MAX_SYSTEM[typ].toLocaleString('sv-SE')}</small>}</div>}
        {red && redOk && <div><small>Spel efter reducering<Info t="Raderna som är kvar efter dina villkor, och hur stor andel av ramen det är." /></small><b>{rader.toLocaleString('sv-SE')} · {Math.round((rader / Math.max(1, fulltRader)) * 100)} %</b></div>}
        <div className={lage === 'budget' && kostnad > budget ? 'over' : ''}><small>Kostnad</small><b>{kr(kostnad)}</b></div>
        {red && redOk && redRes.minUtd != null && rader > 0 && <div><small>Minsta utdelning<Info t="Ungefär vad den sämst betalande raden som är kvar skulle ge om den gick in, uppskattat från spelprocenten." /></small><b>≈ {(redRes.minUtd >= 1000 ? Math.round(redRes.minUtd / 100) * 100 : Math.round(redRes.minUtd / 10) * 10).toLocaleString('sv-SE')} kr</b></div>}
        {red && redOk && redRes.andelChans != null ? <div><small>Behåller av chansen<Info t="Hur stor del av systemets sammanlagda vinstchans som finns kvar efter reduceringen, räknat på dina procent eller spelprocenten. 80 % av chansen för 30 % av kostnaden är en bra reducering." /></small><b>{Math.round(redRes.andelChans * 100)} %</b></div>
          : <div><small>Alla rätt enligt din %<Info t="Chansen att systemet får alla rätt, räknat på de procent du satt på hästarna. Visas bara när du har satt egna procent." /></small><b>{traff == null ? '–' : (traff * 100).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) + ' %'}</b></div>}
        <button type="button" className="rn-spela" onClick={() => document.querySelector('.sys-ruta')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Till ATG ↓</button>
      </div>

      <section className="card sys-ruta">
        <div className="sys-topp">
          <div className="sys-etikett">Systemet</div>
          <div className="sys-rader">
            {avd.map((a, i) => (
              <div key={a.l.avd} className="sys-avd"><span>{a.l.avd}</span>{per[i].map((x) => x.h.nr).sort((p, q) => p - q).join(' ') || '–'}</div>
            ))}
          </div>
          {kanFil(typ) && filKlar && <div className="atg-klar"><b>Filen är nedladdad.</b> Dra in den i rutan "Släpp din fil här" på ATG, kontrollera rader och kostnad och tryck Spela.</div>}
          {filFel && <div className="sys-fel">{filFel}</div>}
        </div>
        <div className="sys-fot">
          <div className="sys-lankar">
            {kanFil(typ) && <button type="button" onClick={kopiera}>{kopierat ? 'Kopierat ✓' : 'Kopiera som text'}</button>}
            {kanFil(typ) && <button type="button" disabled={tomma.length > 0} onClick={() => spelaPaAtg()}>Bara ladda ner filen</button>}
          </div>
          <div className="sys-kassa">
            <div className="sys-summa"><b>{rader.toLocaleString('sv-SE')} {rader === 1 ? 'rad' : 'rader'} · {kr(kostnad)}</b><span>{kr(pris)} per rad</span></div>
            {kanFil(typ)
              ? <a className={'btn atg-knapp' + (tomma.length > 0 ? ' av' : '')} href="https://www.atg.se/spel/reducerat" target="_blank" rel="noopener noreferrer"
                  onClick={(e) => { if (tomma.length > 0 || !spelaPaAtg()) e.preventDefault(); }}>Ladda ner och gå till ATG <span aria-hidden>↗</span></a>
              : <button className="btn atg-knapp" onClick={kopiera}>{kopierat ? 'Kopierat ✓' : 'Kopiera systemet'}</button>}
          </div>
        </div>
      </section>
        </>
      )}
    </main>
  );
}
