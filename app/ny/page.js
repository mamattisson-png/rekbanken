'use client';
import RikText from '@/components/RikText';
import { useDragRank } from '@/lib/dragRank';
import Link from 'next/link';
import LageVaxlare from '@/components/LageVaxlare';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { sparaAnteckning } from '@/lib/sparaAnteckning';
import { fmtOdds, fmtProcent, GRUPPER, betygFor } from '@/lib/rek';
import { mall, tolka, tillState, andraIText, avdVid, markeraStrukna, plockaRank, medRank, rankOrdning, placeraIOrdning } from '@/lib/anteckning';

const GRUPP_FARG = { A: '#14532d', B: '#b8730f', C: '#8b1d1d' };

const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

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

export default function Anteckningar() {
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [text, setText] = useState('');
  const [rank, setRank] = useState({});
  const [procent, setProcent] = useState({});
  const [meny, setMeny] = useState(null); // häst vars gruppval är utfällt
  const [nollMeny, setNollMeny] = useState(false);
  const [avd, setAvd] = useState(1);
  const [status, setStatus] = useState('');
  const [fel, setFel] = useState('');
  const [busy, setBusy] = useState(false);
  const [sparad, setSparad] = useState(null);
  const [nyaStrukna, setNyaStrukna] = useState([]);
  const [flik, setFlik] = useState('dok'); // mobil: dok | panel
  const laddat = useRef(false);
  const ruta = useRef(null);

  // Öppnad från hästkortet: /ny?game=...&date=...
  const [onskatSpel, setOnskatSpel] = useState(null);
  const onskadAvd = useRef(null); // avdelningen man kom ifrån när man växlade från Titta
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('date')) setDate(q.get('date'));
    if (q.get('game')) setOnskatSpel(q.get('game'));
    if (q.get('avd')) onskadAvd.current = { game: q.get('game'), avd: Number(q.get('avd')) || null };
  }, []);

  useEffect(() => {
    setSpelLista(null); setSpelId(null); setSpel(null); setFel('');
    let aktuell = true; // ett äldre svar (annan dag) får inte skriva över ett nyare
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      if (!aktuell) return;
      if (d.error) { setFel(d.error); setSpelLista([]); return; }
      setSpelLista(d.spel);
      const valt = onskatSpel && d.spel.find((x) => x.id === onskatSpel);
      if (valt) setSpelId(valt.id); else if (d.spel.length) setSpelId(d.spel[0].id);
    }).catch((e) => { if (aktuell) { setFel(String(e)); setSpelLista([]); } });
    return () => { aktuell = false; };
  }, [date, onskatSpel]);

  useEffect(() => {
    if (!spelId) return;
    const url = `/ny?date=${date}&game=${encodeURIComponent(spelId)}`;
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, '', url);
  }, [spelId, date]);

  useEffect(() => {
    if (!spelId) return;
    laddat.current = false;
    setSpel(null); setText(''); setRank({}); setProcent({}); setStatus(''); setSparad(null); setAvd(1);
    let aktuell = true; // byter man spel innan det förra hunnit laddas får det förra inte skriva över texten
    (async () => {
      const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((x) => x.json());
      if (!aktuell) return;
      if (r.error) { setFel(r.error); return; }
      setSpel(r);
      const { data } = await supabase.from('anteckningar').select('text, meta, updated_at').eq('game_id', spelId).maybeSingle();
      if (!aktuell) return;
      let utkast = null;
      try { utkast = JSON.parse(localStorage.getItem('utkast2:' + spelId) || 'null'); } catch {}
      const ladda = (t, metaRank, metaProcent) => {
        const p = plockaRank(t); // gamla texter kan ha [Rank N] i sig
        setText(markeraStrukna(p.text, r));
        setRank({ ...p.rank, ...(metaRank || {}) });
        setProcent(metaProcent || {});
      };
      const lika = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
      if (utkast && (!data || utkast.text !== data.text || !lika(utkast.rank, data.meta?.rank) || !lika(utkast.procent, data.meta?.procent))) { ladda(utkast.text, utkast.rank, utkast.procent); setStatus('Osparat utkast återställt'); }
      else if (data) { ladda(data.text, data.meta?.rank, data.meta?.procent); setSparad(data.updated_at); }
      else setText(mall(r));
      laddat.current = true;
      if (onskadAvd.current?.game === spelId && onskadAvd.current.avd) {
        const a = onskadAvd.current.avd;
        setAvd(a);
        // Visa den avdelningens text i rutan
        setTimeout(() => {
          const rot = document.querySelector('.rik-text');
          const rad = rot && [...rot.childNodes].find((n) => (n.textContent || '').startsWith(`${r.typ}-${a} `));
          if (rad) { rot.scrollTop = 0; rad.scrollIntoView({ block: 'center' }); }
        }, 300);
      }
      onskadAvd.current = null;
    })();
    return () => { aktuell = false; };
  }, [spelId]);

  // Kolla strykningar hos ATG varannan minut medan sidan är öppen
  useEffect(() => {
    if (!spelId || !spel) return;
    const id = setInterval(async () => {
      try {
        const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((x) => x.json());
        if (r.error || !r.lopp) return;
        const fore = new Set(spel.lopp.flatMap((l) => l.hastar.filter((h) => h.struken).map((h) => l.avd + ':' + h.nr)));
        const nya = r.lopp.flatMap((l) => l.hastar.filter((h) => h.struken && !fore.has(l.avd + ':' + h.nr)).map((h) => `${l.titel}: ${h.nr} ${h.name}`));
        setSpel(r);
        setText((t) => markeraStrukna(t, r));
        if (nya.length) setNyaStrukna((x) => [...x, ...nya]);
      } catch {}
    }, 120000);
    return () => clearInterval(id);
  }, [spelId, spel]);

  useEffect(() => {
    if (!laddat.current || !spelId) return;
    // Bara öppnat, inget skrivet: spara inget utkast (annars låses rankningen på Omgång i onödan)
    const tomt = spel && !Object.keys(rank || {}).length && !Object.keys(procent || {}).length && !tolka(text || '', spel).some((r) => String(r.comment || '').trim());
    if (tomt && sparad === null) { localStorage.removeItem('utkast2:' + spelId); return; }
    localStorage.setItem('utkast2:' + spelId, JSON.stringify({ text, rank, procent }));
  }, [text, rank, procent, spelId]);

  const rader = useMemo(() => (spel ? medRank(tolka(text, spel), rank, spel) : []), [text, rank, spel]);
  const st = useMemo(() => (spel ? tillState(text, spel) : null), [text, spel]);
  const lopp = spel?.lopp.find((l) => l.avd === avd) || spel?.lopp[0];
  // Rankningen: A, B, C i ordning. Platsen i listan är ranken.
  const ordning = useMemo(() => rankOrdning(lopp, st, rank), [lopp, st, rank]);
  const ejRankade = useMemo(() => (lopp ? lopp.hastar.filter((h) => !ordning.some((o) => o.h.nr === h.nr)).sort((a, b) => (a.struken - b.struken) || (a.nr - b.nr)) : []), [lopp, ordning]);
  const pct = (nr) => procent[lopp.avd + ':' + nr] || 0;
  const summa = ordning.reduce((t, o) => t + pct(o.h.nr), 0);



  // Flyttar en häst till grupp g (null = ej rankad), före häst foreNr eller sist i gruppen
  function placera(nr, g, foreNr) {
    const a = lopp.avd, pre = a + ':';
    const ny = placeraIOrdning(ordning, nr, g, foreNr);
    setRank((x) => {
      const ut = Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith(pre)));
      ny.forEach((o, i) => { ut[pre + o.nr] = i + 1; });
      return ut;
    });
    const gammal = ordning.find((o) => o.h.nr === nr)?.g || null;
    if (gammal !== g) setText((t) => andraIText(t, a, nr, 'betyg', g ? betygFor(g) : null));
    setMeny(null);
    if (!g) setProcent((x) => { const u = { ...x }; delete u[pre + nr]; return u; });
  }
  function upp(i) {
    const o = ordning[i], fore = ordning[i - 1];
    if (!fore) return;
    if (fore.g === o.g) placera(o.h.nr, o.g, fore.h.nr);
    else placera(o.h.nr, fore.g, null); // överst i B -> sist i A
  }
  function ner(i) {
    const o = ordning[i], nasta = ordning[i + 1];
    if (!nasta) return;
    if (nasta.g !== o.g) return placera(o.h.nr, nasta.g, nasta.h.nr); // sist i A -> först i B
    const efter = ordning[i + 2];
    placera(o.h.nr, o.g, efter && efter.g === o.g ? efter.h.nr : null);
  }
  const sattPct = (nr, v) => setProcent((x) => ({ ...x, [lopp.avd + ':' + nr]: Math.max(0, Math.min(100, Math.round(Number(v) || 0))) }));

  // Dra och släpp, mjuka förflyttningar och tangentbord i rankningslistan
  const panelRef = useRef(null);
  const ordNyckel = ordning.map((o) => o.g + o.h.nr).join(',') + '|' + ejRankade.map((h) => h.nr).join(',');
  const drag = useDragRank({ rot: panelRef, onSlapp: placera, nyckel: ordNyckel });
  const fokus = (nr) => setTimeout(() => panelRef.current?.querySelector(`[data-rad="${nr}"]`)?.focus(), 40);
  function tangent(e, h, i) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
    const k = e.key;
    const rader = [...(panelRef.current?.querySelectorAll('[data-rad]') || [])];
    const har = rader.indexOf(e.currentTarget);
    if ((k === 'ArrowUp' || k === 'ArrowDown') && (e.altKey || e.shiftKey) && i != null) {
      e.preventDefault(); if (k === 'ArrowUp') upp(i); else ner(i); drag.blinka(h.nr); fokus(h.nr);
    } else if (k === 'ArrowUp' || k === 'ArrowDown') {
      e.preventDefault(); rader[har + (k === 'ArrowUp' ? -1 : 1)]?.focus();
    } else if (/^[abc]$/i.test(k) && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); placera(h.nr, k.toUpperCase(), null); drag.blinka(h.nr); fokus(h.nr);
    } else if (k === 'Delete' || k === 'Backspace' || k === '0') {
      e.preventDefault(); placera(h.nr, null); fokus(h.nr);
    }
  }

  // Nollställ rankningen: grupper, ordning och procent
  const antalRankade = (a) => spel ? spel.lopp.filter((l) => a == null || l.avd === a).reduce((t, l) => t + rankOrdning(l, st, rank).length, 0) + Object.keys(procent).filter((k) => a == null || k.startsWith(a + ':')).length : 0;
  function nollstall(alla) {
    const fraga = alla ? 'Ta bort all rankning i hela omgången?' : `Ta bort rankningen i ${lopp.titel}?`;
    setNollMeny(false);
    if (!window.confirm(fraga + ' Grupp (A, B, C), ordning och procent försvinner. Kommentarerna ligger kvar. Det sparas först när du trycker Spara.')) return;
    const avds = alla ? spel.lopp.map((l) => l.avd) : [lopp.avd];
    const traff = (k) => avds.some((a) => k.startsWith(a + ':'));
    setRank((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !traff(k))));
    setProcent((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !traff(k))));
    setText((t) => {
      for (const l of spel.lopp) if (avds.includes(l.avd)) for (const o of rankOrdning(l, st, rank)) t = andraIText(t, l.avd, o.h.nr, 'betyg', null);
      return t;
    });
  }

  async function spara() {
    if (!spel) return;
    setBusy(true); setStatus('');
    const vald = spelLista.find((s) => s.id === spelId);
    const r = await sparaAnteckning({ spel, spelId, date, bana: vald?.bana, text, rank, procent });
    setBusy(false);
    if (r.error) { setStatus(r.error); return; }
    localStorage.removeItem('utkast2:' + spelId);
    setSparad(new Date().toISOString());
    setStatus(`Sparat · ${r.antal} rekar`);
  }

  async function laddaNerWord() {
    const vald = spelLista.find((x) => x.id === spelId);
    const d = date.slice(2).replace(/-/g, ''); // 2026-12-12 -> 261212
    const titel = [spel.typ, vald?.bana, d].filter(Boolean).join(' ').replace(/[\/:*?"<>|]/g, '');
    const { wordFil } = await import('@/lib/word');
    const blob = await wordFil({ spel, text, rank, titel });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = titel + '.docx';
    a.click();
  }

  function aterstall() {
    if (!spel || !window.confirm('Ersätta texten med en tom mall? Det du skrivit försvinner om du inte sparat.')) return;
    setText(mall(spel));
    setRank({});
    setProcent({});
  }

  return (
    <main style={{ maxWidth: 1240 }}>
      {/* Samma överdel som Omgång: dag med pilar och spelen som kort */}
      <div className="omg-topp">
        <div className="dag-val">
          <button type="button" className="dag-pil" aria-label="Föregående dag" onClick={() => setDate(flyttaDag(date, -1))}>‹</button>
          <div className="dag-namn">
            <h1>{dagRubrik(date)}</h1>
            <span className="muted">{datumRad(date)}</span>
          </div>
          <button type="button" className="dag-pil" aria-label="Nästa dag" onClick={() => setDate(flyttaDag(date, 1))}>›</button>
        </div>
        <div className="flex omg-knappar">
          {spelId && <Link href={`/system?date=${date}&game=${encodeURIComponent(spelId)}`} className="btn alt">Bygg system</Link>}
          <details className="omg-mer">
            <summary className="btn alt" aria-label="Fler val">⋯</summary>
            <div className="omg-mer-meny">
              <label className="omg-mer-rad">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /></svg>
                Välj datum
                <input type="date" value={date} onChange={(e) => { if (e.target.value) { setDate(e.target.value); e.target.closest('details')?.removeAttribute('open'); } }} aria-label="Välj datum" />
              </label>
              {date !== idagStr() && <button type="button" className="omg-mer-rad" onClick={(e) => { setDate(idagStr()); e.currentTarget.closest('details')?.removeAttribute('open'); }}>↺ Till idag</button>}
            </div>
          </details>
        </div>
      </div>

      <section className="spel-rad">
        {spelLista === null && <div className="muted">Hämtar dagens spel…</div>}
        {spelLista && spelLista.length === 0 && !fel && <div className="muted">Inga spel den här dagen.</div>}
        {[...(spelLista || [])].sort((x, y) => String(x.start || '').localeCompare(String(y.start || ''))).map((s) => (
          <button key={s.id} type="button" className={'spel-kort' + (s.id === spelId ? ' on' : '') + (s.status === 'results' ? ' klar' : '')} onClick={() => setSpelId(s.id)}>
            <span className="spel-tid">{s.start ? klock(s.start) : '–'}</span>
            <span className={'spel-typ typ-' + String(s.typ || '').toLowerCase()}>{s.typ}</span>
            <span className="spel-bana">{s.bana}</span>
          </button>
        ))}
        {fel && <div className="msg err" style={{ width: '100%' }}>{fel}</div>}
      </section>
      {spelId && <LageVaxlare lage="skriv" date={date} game={spelId} avd={avd} />}

      {spelId && !spel && !fel && <div className="muted" style={{ marginTop: 20 }}>Hämtar startlistan…</div>}

      {nyaStrukna.length > 0 && (
        <div className="msg err" style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span><b>Ny strykning:</b> {nyaStrukna.join(' · ')}. Markerad i dokumentet.</span>
          <button onClick={() => setNyaStrukna([])} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'inherit', fontWeight: 600 }}>OK</button>
        </div>
      )}

      {spel && st && (
        <>
        <div className="mobilflikar">
          <button className={flik === 'dok' ? 'on' : ''} onClick={() => setFlik('dok')}>Dokument</button>
          <button className={flik === 'panel' ? 'on' : ''} onClick={() => setFlik('panel')}>Rankning</button>
        </div>
        <div className="nyrek-layout" data-flik={flik} style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 16, alignItems: 'flex-start' }}>
          {/* Dokumentet */}
          <section className="card nyrek-dok" style={{ flex: '999 1 560px', minWidth: 0, overflow: 'hidden' }}>
            <div className="rt-verktyg">
              <button type="button" onMouseDown={(e) => { e.preventDefault(); ruta.current?.fet(); }} title="Fet stil (Ctrl+B)"><b>B</b></button>
              <span className="muted" style={{ fontSize: 12.5 }}>Markera text och tryck B eller Ctrl+B för fet stil. Hästnamnen blir feta av sig själva.</span>
            </div>
            <RikText
              ref={ruta}
              value={text}
              onChange={(t) => setText(t)}
              onMarkor={(pos) => { if (pos != null && spel) setAvd(avdVid(text, pos)); }}
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); spara(); } }}
              style={{ minHeight: '75vh', fontSize: 16, lineHeight: 1.7, padding: '22px 26px', outline: 'none', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
            />
            <div className="flex" style={{ padding: '12px 16px', borderTop: '1px solid #ebe8df', justifyContent: 'space-between' }}>
              <div className="flex nyrek-knappar">
                <button className="btn" onClick={spara} disabled={busy}>{busy ? 'Sparar…' : 'Spara'}</button>
                <button className="btn alt" onClick={aterstall}>Tom mall</button>
                <button className="btn alt" onClick={laddaNerWord}>Ladda ner Word</button>
                <Link className="btn alt" href={`/system?date=${date}&game=${encodeURIComponent(spelId)}`}>Bygg system</Link>
                <Link className="btn alt" href={`/lordag?date=${date}&game=${encodeURIComponent(spelId)}`}>📱 Lördagsläge</Link>
                <a className="btn orange" href={'/stream?game=' + encodeURIComponent(spelId)} target="_blank" rel="noreferrer">Öppna stream-läge</a>
              </div>
              <span className="muted" style={{ fontSize: 14 }}>
                {rader.length} hästar med rek · {status || (sparad ? 'Senast sparad ' + new Date(sparad).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : 'Ctrl+S sparar')}
              </span>
            </div>
          </section>

          {/* Panelen följer avdelningen du skriver i */}
          <aside ref={panelRef} className="card nyrek-panel" style={{ flex: '1 1 400px', position: 'sticky', top: 12, maxHeight: 'calc(100vh - 24px)', overflow: 'auto', background: '#f4f2ec' }}>
            {drag.mal && <div className="rank-mal" style={{ top: drag.mal.y }} />}
            <div style={{ padding: '10px 14px', background: '#16352a', color: '#fff' }}>
              <div className="flex" style={{ gap: 6 }}>
                {spel.lopp.map((l) => (
                  <button key={l.avd} onClick={() => setAvd(l.avd)}
                    style={{ font: 'inherit', fontSize: 13, fontWeight: 600, minHeight: 32, padding: '0 10px', borderRadius: 16, cursor: 'pointer',
                      border: '1px solid #4a6b5e', background: l.avd === lopp.avd ? '#e8833a' : 'transparent', color: l.avd === lopp.avd ? '#1c1f1d' : '#c9d6cf' }}>
                    {l.avd}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 8, position: 'relative' }}>
                <span style={{ fontWeight: 600 }}>{lopp.titel} <span style={{ fontWeight: 400, color: '#c9d6cf', fontSize: 13 }}>· {[lopp.distans && `${lopp.distans} m`, lopp.startmetod].filter(Boolean).join(' · ')}</span></span>
                <button onClick={() => setNollMeny((x) => !x)} disabled={!antalRankade(null)}
                  style={{ font: 'inherit', fontSize: 12, background: 'transparent', color: '#c9d6cf', border: '1px solid #4a6b5e', borderRadius: 12, padding: '3px 9px', cursor: 'pointer', opacity: antalRankade(null) ? 1 : 0.4 }}>
                  Nollställ
                </button>
                {nollMeny && (
                  <div style={{ position: 'absolute', right: 0, top: 30, zIndex: 3, background: '#fff', color: '#1c1f1d', border: '1px solid #dcd8cc', borderRadius: 10, boxShadow: '0 6px 18px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
                    <button className="nollval" onClick={() => nollstall(false)} disabled={!antalRankade(lopp.avd)}>Bara {lopp.titel}</button>
                    <button className="nollval" onClick={() => nollstall(true)}>Hela omgången</button>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '8px 10px', padding: '6px 10px', borderRadius: 8, fontSize: 13,
              background: summa === 100 ? '#dcefe3' : '#fde7d3', color: summa === 100 ? '#14532d' : '#8a3b0a' }}>
              <b style={{ whiteSpace: 'nowrap' }}>Summa {summa} %</b>
              <div style={{ flex: 1, height: 6, background: 'rgba(0,0,0,0.08)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: Math.min(100, summa) + '%', background: summa === 100 ? '#14532d' : '#b8730f' }} />
              </div>
              <span style={{ whiteSpace: 'nowrap' }}>{summa === 100 ? 'Klart' : summa < 100 ? `${100 - summa} % kvar` : `${summa - 100} % för mycket`}</span>
            </div>

            <div className="rankrad rubrikrad">
              <span style={{ width: 58 }}>Rank</span><span style={{ flex: 1 }}>Häst</span><span className="r-spel">Spelad</span><span className="r-pct">Din %</span><span className="r-varde">Värde</span><span style={{ width: 22 }} />
            </div>

            {GRUPPER.map((g) => {
              const iGrupp = ordning.map((o, i) => ({ ...o, i })).filter((o) => o.g === g);
              return (
                <section key={g} data-zon={g}
                  style={{ margin: '0 10px 8px', background: '#fff', border: '1px solid #dcd8cc', borderRadius: 10, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '4px 10px', background: GRUPP_FARG[g], color: '#fff' }}>
                    <b style={{ fontSize: 14 }}>{g}</b>
                    <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 600 }}>{iGrupp.reduce((t, o) => t + pct(o.h.nr), 0)} %</span>
                  </div>
                  {!iGrupp.length && <div className="muted" style={{ padding: '6px 10px', fontSize: 12 }}>Dra hit en häst eller tryck {g} under Ej rankade.</div>}
                  {iGrupp.map(({ h, i }) => {
                    const p = pct(h.nr);
                    const kant = p && h.spelprocent != null ? Math.round(p - h.spelprocent) : null;
                    return (
                      <div key={h.nr} data-rad={h.nr} {...drag.rad(h.nr)} tabIndex={0} onKeyDown={(e) => tangent(e, h, i)} className={'rank-rad' + (drag.flyttad === h.nr ? ' flyttad' : '')}
                        style={{ borderTop: '1px solid #f1efe8', opacity: drag.dras?.nr === h.nr ? 0.25 : h.struken ? 0.45 : 1 }}>
                        <div className="rankrad">
                          <span aria-hidden="true" className="r-grepp">⋮⋮</span>
                          <button onClick={() => setMeny(meny === h.nr ? null : h.nr)} title="Byt grupp" className="r-rank" style={{ background: GRUPP_FARG[g] }}>{i + 1}</button>
                          <span className="r-nr">{h.nr}</span>
                          <span className="r-namn" style={{ textDecoration: h.struken ? 'line-through' : 'none' }} title={h.name}>{h.name}</span>
                          <span className="r-spel">{h.spelprocent != null ? fmtProcent(h.spelprocent) : ''}</span>
                          <span className="r-pct">
                            <input type="number" min="0" max="100" inputMode="numeric" value={p || ''} placeholder="0"
                              onChange={(e) => sattPct(h.nr, e.target.value)} aria-label={'Din procent för ' + h.name} />
                          </span>
                          <span className="r-varde" title="Din procent minus spelprocenten"
                            style={kant == null ? undefined : { background: kant >= 3 ? '#dcefe3' : kant <= -3 ? '#fbdada' : '#ecebe6', color: kant >= 3 ? '#14532d' : kant <= -3 ? '#8b1d1d' : '#3d4a44' }}>
                            {kant == null ? '' : (kant > 0 ? '+' : '') + kant}
                          </span>
                          <span className="r-pilar">
                            <button onClick={() => { upp(i); drag.blinka(h.nr); }} disabled={i === 0} aria-label="Flytta upp">▲</button>
                            <button onClick={() => { ner(i); drag.blinka(h.nr); }} disabled={i === ordning.length - 1} aria-label="Flytta ner">▼</button>
                          </span>
                        </div>
                        {meny === h.nr && (
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '4px 10px 8px 42px', background: '#faf9f6', fontSize: 12, color: '#5b6b63', flexWrap: 'wrap' }}>
                            Flytta till
                            {GRUPPER.filter((x) => x !== g).map((x) => (
                              <button key={x} onClick={() => placera(h.nr, x, null)} className="rankgrupp" style={{ color: GRUPP_FARG[x] }}>{x}</button>
                            ))}
                            <button onClick={() => placera(h.nr, null)} className="rankgrupp" style={{ width: 'auto', padding: '0 8px' }}>Ta bort</button>
                            {h.odds && <span style={{ marginLeft: 'auto' }}>Odds {fmtOdds(h.odds)}</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              );
            })}

            <section data-zon="ej"
              style={{ margin: '0 10px 8px', background: '#fff', border: '1px solid #dcd8cc', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ padding: '4px 10px', background: '#16352a', color: '#fff', fontWeight: 700, fontSize: 13 }}>Ej rankade</div>
              {ejRankade.map((h) => (
                <div key={h.nr} data-rad={h.nr} {...(h.struken ? {} : drag.rad(h.nr))} tabIndex={0} onKeyDown={(e) => tangent(e, h, null)} className={'rankrad rank-rad' + (drag.flyttad === h.nr ? ' flyttad' : '')} style={{ borderTop: '1px solid #f1efe8', opacity: drag.dras?.nr === h.nr ? 0.25 : h.struken ? 0.45 : 1 }}>
                  <span aria-hidden="true" className="r-grepp">⋮⋮</span>
                  <span className="r-nr">{h.nr}</span>
                  <span className="r-namn" style={{ textDecoration: h.struken ? 'line-through' : 'none' }} title={h.name}>{h.name}{h.struken ? ' · struken' : ''}</span>
                  <span className="r-spel">{h.spelprocent != null ? fmtProcent(h.spelprocent) : ''}</span>
                  {!h.struken && GRUPPER.map((x) => (
                    <button key={x} onClick={() => placera(h.nr, x, null)} className="rankgrupp" style={{ color: GRUPP_FARG[x] }} aria-label={'Lägg i ' + x}>{x}</button>
                  ))}
                </div>
              ))}
              {!ejRankade.length && <div className="muted" style={{ padding: '6px 10px', fontSize: 12 }}>Alla hästar är rankade.</div>}
            </section>

            <div className="muted" style={{ padding: '4px 14px 12px', fontSize: 12 }}>
              Dra i ⋮⋮ för att flytta, även mellan grupperna. Tangentbord: klicka på en häst, ↑↓ väljer, Alt+↑↓ flyttar, A, B, C byter grupp, 0 tar bort.
            </div>
          </aside>
        </div>
        </>
      )}
    </main>
  );
}
