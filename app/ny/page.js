'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { fmtOdds, fmtProcent, GRUPPER, GRUPP_NAMN, betygFor } from '@/lib/rek';
import { mall, tolka, tillState, andraIText, avdVid, markeraStrukna, plockaRank, medRank, rankOrdning, placeraIOrdning } from '@/lib/anteckning';

const GRUPP_FARG = { A: '#14532d', B: '#b8730f', C: '#8b1d1d' };

const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

export default function Anteckningar() {
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [text, setText] = useState('');
  const [rank, setRank] = useState({});
  const [procent, setProcent] = useState({});
  const [dras, setDras] = useState(null);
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
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('date')) setDate(q.get('date'));
    if (q.get('game')) setOnskatSpel(q.get('game'));
  }, []);

  useEffect(() => {
    setSpelLista(null); setSpelId(null); setSpel(null); setFel('');
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      if (d.error) { setFel(d.error); setSpelLista([]); return; }
      setSpelLista(d.spel);
      const valt = onskatSpel && d.spel.find((x) => x.id === onskatSpel);
      if (valt) setSpelId(valt.id); else if (d.spel.length) setSpelId(d.spel[0].id);
    }).catch((e) => { setFel(String(e)); setSpelLista([]); });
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
    (async () => {
      const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((x) => x.json());
      if (r.error) { setFel(r.error); return; }
      setSpel(r);
      const { data } = await supabase.from('anteckningar').select('text, meta, updated_at').eq('game_id', spelId).maybeSingle();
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
    })();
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
    if (laddat.current && spelId) localStorage.setItem('utkast2:' + spelId, JSON.stringify({ text, rank, procent }));
  }, [text, rank, procent, spelId]);

  const rader = useMemo(() => (spel ? medRank(tolka(text, spel), rank, spel) : []), [text, rank, spel]);
  const st = useMemo(() => (spel ? tillState(text, spel) : null), [text, spel]);
  const lopp = spel?.lopp.find((l) => l.avd === avd) || spel?.lopp[0];
  // Rankningen: A, B, C i ordning. Platsen i listan är ranken.
  const ordning = useMemo(() => rankOrdning(lopp, st, rank), [lopp, st, rank]);
  const ejRankade = useMemo(() => (lopp ? lopp.hastar.filter((h) => !ordning.some((o) => o.h.nr === h.nr)).sort((a, b) => (a.struken - b.struken) || (a.nr - b.nr)) : []), [lopp, ordning]);
  const pct = (nr) => procent[lopp.avd + ':' + nr] || 0;
  const summa = ordning.reduce((t, o) => t + pct(o.h.nr), 0);

  const folj = () => { const el = ruta.current; if (el && spel) setAvd(avdVid(el.value, el.selectionStart)); };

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
  const slapp = (e, g, foreNr) => { e.preventDefault(); e.stopPropagation(); const nr = Number(e.dataTransfer.getData('text/plain')); setDras(null); if (nr) placera(nr, g, foreNr); };
  const dra = (nr) => ({ draggable: true, onDragStart: (e) => { e.dataTransfer.setData('text/plain', String(nr)); setDras(nr); }, onDragEnd: () => setDras(null) });

  // Nollställ rankningen: grupper, ordning och procent
  const antalRankade = (a) => spel ? spel.lopp.filter((l) => a == null || l.avd === a).reduce((t, l) => t + rankOrdning(l, st, rank).length, 0) + Object.keys(procent).filter((k) => a == null || k.startsWith(a + ':')).length : 0;
  function nollstall(alla) {
    const fraga = alla ? 'Ta bort all rankning i hela omgången?' : `Ta bort rankningen i ${lopp.titel}?`;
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
    const source = 'app:' + spelId;
    const { error: e1 } = await supabase.from('anteckningar').upsert(
      { game_id: spelId, race_date: date, track: vald?.bana || null, text, meta: { rank, procent }, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,game_id' }
    );
    if (e1) { setBusy(false); setStatus('Kunde inte spara: ' + e1.message); return; }
    const { data: gamla } = await supabase.from('reks').select('horse_kort, result').eq('source', source);
    const res = Object.fromEntries((gamla || []).filter((g) => g.result).map((g) => [g.horse_kort, g.result]));
    await supabase.from('reks').delete().eq('source', source);
    const nya = rader.map(({ avd: _a, ...r }) => ({ ...r, race_date: date, source, result: null }));
    let fel2 = null;
    if (nya.length) {
      const { data: ins, error } = await supabase.from('reks').insert(nya).select('id, horse_kort');
      fel2 = error;
      for (const x of ins || []) if (res[x.horse_kort]) await supabase.from('reks').update({ result: res[x.horse_kort] }).eq('id', x.id);
    }
    setBusy(false);
    if (fel2) { setStatus('Anteckningen sparades men inte rekarna: ' + fel2.message); return; }
    localStorage.removeItem('utkast2:' + spelId);
    setSparad(new Date().toISOString());
    setStatus(`Sparat · ${nya.length} rekar`);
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
      <div className="eyebrow">Anteckningar</div>
      <h1>Skriv rekar</h1>

      <section className="card pad" style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
        <label style={{ width: 180 }}>Dag<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <div style={{ flex: '1 1 300px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#3d4a44', marginBottom: 6 }}>Spel</div>
          {spelLista === null && <div className="muted">Hämtar spel…</div>}
          {spelLista && spelLista.length === 0 && !fel && <div className="muted">Inga spel den dagen.</div>}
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
            <textarea
              ref={ruta}
              value={text}
              onChange={(e) => { setText(e.target.value); folj(); }}
              onSelect={folj}
              onClick={folj}
              onKeyUp={folj}
              onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); spara(); } }}
              spellCheck={false}
              style={{ border: 0, borderRadius: 0, minHeight: '75vh', fontSize: 16, lineHeight: 1.7, padding: '22px 26px', resize: 'vertical', display: 'block' }}
            />
            <div className="flex" style={{ padding: '12px 16px', borderTop: '1px solid #ebe8df', justifyContent: 'space-between' }}>
              <div className="flex nyrek-knappar">
                <button className="btn" onClick={spara} disabled={busy}>{busy ? 'Sparar…' : 'Spara'}</button>
                <button className="btn alt" onClick={aterstall}>Tom mall</button>
                <button className="btn alt" onClick={laddaNerWord}>Ladda ner Word</button>
                <a className="btn orange" href={'/stream?game=' + encodeURIComponent(spelId)} target="_blank" rel="noreferrer">Öppna stream-läge</a>
              </div>
              <span className="muted" style={{ fontSize: 14 }}>
                {rader.length} hästar med rek · {status || (sparad ? 'Senast sparad ' + new Date(sparad).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : 'Ctrl+S sparar')}
              </span>
            </div>
          </section>

          {/* Panelen följer avdelningen du skriver i */}
          <aside className="card nyrek-panel" style={{ flex: '1 1 400px', position: 'sticky', top: 12, maxHeight: 'calc(100vh - 24px)', overflow: 'auto', background: '#f4f2ec' }}>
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
              <div style={{ marginTop: 8, fontWeight: 600 }}>{lopp.titel} <span style={{ fontWeight: 400, color: '#c9d6cf', fontSize: 13 }}>· {[lopp.distans && `${lopp.distans} m`, lopp.startmetod].filter(Boolean).join(' · ')}</span></div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button onClick={() => nollstall(false)} disabled={!antalRankade(lopp.avd)}
                  style={{ font: 'inherit', fontSize: 12, background: 'transparent', color: '#f4f2ec', border: '1px solid #4a6b5e', borderRadius: 12, padding: '4px 10px', cursor: 'pointer', opacity: antalRankade(lopp.avd) ? 1 : 0.4 }}>
                  Nollställ rank i {lopp.titel}
                </button>
                <button onClick={() => nollstall(true)} disabled={!antalRankade(null)}
                  style={{ font: 'inherit', fontSize: 12, background: 'transparent', color: '#c9d6cf', border: '1px solid #4a6b5e', borderRadius: 12, padding: '4px 10px', cursor: 'pointer', opacity: antalRankade(null) ? 1 : 0.4 }}>
                  Hela omgången
                </button>
              </div>
            </div>

            {/* Summa procent */}
            <div style={{ margin: '10px 10px 0', padding: '8px 12px', borderRadius: 10, background: summa === 100 ? '#dcefe3' : '#fde7d3', color: summa === 100 ? '#14532d' : '#8a3b0a', fontSize: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <b>Summa {summa} %</b>
                <span>{summa === 100 ? 'Precis 100 %' : summa < 100 ? `${100 - summa} % kvar` : `${summa - 100} % för mycket`}</span>
              </div>
              <div style={{ height: 6, background: 'rgba(0,0,0,0.08)', borderRadius: 4, marginTop: 6, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: Math.min(100, summa) + '%', background: summa === 100 ? '#14532d' : '#b8730f' }} />
              </div>
            </div>

            {GRUPPER.map((g) => {
              const iGrupp = ordning.map((o, i) => ({ ...o, i })).filter((o) => o.g === g);
              return (
                <section key={g} onDragOver={(e) => e.preventDefault()} onDrop={(e) => slapp(e, g, null)}
                  style={{ margin: 10, background: '#fff', border: '1px solid #dcd8cc', borderRadius: 12, overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '7px 12px', background: GRUPP_FARG[g], color: '#fff' }}>
                    <b style={{ fontSize: 18 }}>{g}</b>
                    <span style={{ fontSize: 12, opacity: 0.85 }}>{GRUPP_NAMN[g]}</span>
                    <span style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 600 }}>{iGrupp.reduce((t, o) => t + pct(o.h.nr), 0)} %</span>
                  </div>
                  {!iGrupp.length && <div className="muted" style={{ padding: '10px 12px', fontSize: 13 }}>Dra hit en häst eller tryck {g} på den.</div>}
                  {iGrupp.map(({ h, i }) => {
                    const p = pct(h.nr);
                    const kant = p && h.spelprocent != null ? Math.round(p - h.spelprocent) : null;
                    return (
                      <div key={h.nr} {...dra(h.nr)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => slapp(e, g, h.nr)}
                        style={{ padding: '7px 10px', borderTop: '1px solid #f1efe8', opacity: dras === h.nr ? 0.4 : h.struken ? 0.45 : 1, background: '#fff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span aria-hidden="true" title="Dra för att flytta" style={{ color: '#b8b2a3', cursor: 'grab', letterSpacing: -2 }}>⋮⋮</span>
                          <span style={{ minWidth: 26, height: 24, borderRadius: 6, background: '#16352a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12 }}>{i + 1}</span>
                          <span style={{ width: 20, fontWeight: 700, color: '#5b6b63', fontSize: 13 }}>{h.nr}</span>
                          <span style={{ fontWeight: 600, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: h.struken ? 'line-through' : 'none' }}>{h.name}</span>
                          <button onClick={() => upp(i)} disabled={i === 0} aria-label="Flytta upp" className="rankpil">▲</button>
                          <button onClick={() => ner(i)} disabled={i === ordning.length - 1} aria-label="Flytta ner" className="rankpil">▼</button>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5, paddingLeft: 22, flexWrap: 'wrap' }}>
                          <button onClick={() => sattPct(h.nr, p - 1)} aria-label="Minska procent" className="rankpil">−</button>
                          <input type="number" min="0" max="100" inputMode="numeric" value={p || ''} placeholder="0"
                            onChange={(e) => sattPct(h.nr, e.target.value)} aria-label={'Procent för ' + h.name}
                            style={{ width: 54, padding: '4px 6px', fontSize: 14, fontWeight: 700, textAlign: 'center' }} />
                          <button onClick={() => sattPct(h.nr, p + 1)} aria-label="Öka procent" className="rankpil">+</button>
                          <span style={{ fontSize: 13, color: '#5b6b63' }}>%</span>
                          {kant != null && (
                            <span title="Din procent minus spelprocenten" style={{ fontSize: 12, fontWeight: 700, padding: '2px 7px', borderRadius: 7,
                              background: kant >= 3 ? '#dcefe3' : kant <= -3 ? '#fbdada' : '#ecebe6', color: kant >= 3 ? '#14532d' : kant <= -3 ? '#8b1d1d' : '#3d4a44' }}>
                              {kant > 0 ? '+' : ''}{kant}
                            </span>
                          )}
                          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#8a3b0a', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {[h.spelprocent != null && 'Spelad ' + fmtProcent(h.spelprocent), h.odds && fmtOdds(h.odds)].filter(Boolean).join(' · ')}
                          </span>
                          <span style={{ display: 'flex', gap: 3 }}>
                            {GRUPPER.filter((x) => x !== g).map((x) => (
                              <button key={x} onClick={() => placera(h.nr, x, null)} className="rankgrupp" style={{ color: GRUPP_FARG[x] }} aria-label={'Flytta till ' + x}>{x}</button>
                            ))}
                            <button onClick={() => placera(h.nr, null)} className="rankgrupp" aria-label="Ta bort ur rankningen" title="Ta bort ur rankningen">✕</button>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </section>
              );
            })}

            <section onDragOver={(e) => e.preventDefault()} onDrop={(e) => slapp(e, null)}
              style={{ margin: 10, background: '#fff', border: '1px solid #dcd8cc', borderRadius: 12, overflow: 'hidden' }}>
              <div style={{ padding: '7px 12px', background: '#16352a', color: '#fff', fontWeight: 700, fontSize: 14 }}>Ej rankade</div>
              {ejRankade.map((h) => (
                <div key={h.nr} {...dra(h.nr)} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px', borderTop: '1px solid #f1efe8', opacity: dras === h.nr ? 0.4 : h.struken ? 0.45 : 1 }}>
                  <span aria-hidden="true" style={{ color: '#b8b2a3', cursor: 'grab', letterSpacing: -2 }}>⋮⋮</span>
                  <span style={{ width: 20, fontWeight: 700, color: '#5b6b63', fontSize: 13 }}>{h.nr}</span>
                  <span style={{ fontWeight: 600, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: h.struken ? 'line-through' : 'none' }}>{h.name}{h.struken ? ' · struken' : ''}</span>
                  <span style={{ fontSize: 12, color: '#8a3b0a', fontWeight: 600, whiteSpace: 'nowrap' }}>{[h.spelprocent != null && fmtProcent(h.spelprocent), h.odds && fmtOdds(h.odds)].filter(Boolean).join(' · ')}</span>
                  {!h.struken && GRUPPER.map((x) => (
                    <button key={x} onClick={() => placera(h.nr, x, null)} className="rankgrupp" style={{ color: GRUPP_FARG[x] }} aria-label={'Lägg i ' + x}>{x}</button>
                  ))}
                </div>
              ))}
              {!ejRankade.length && <div className="muted" style={{ padding: '10px 12px', fontSize: 13 }}>Alla hästar är rankade.</div>}
            </section>

            <div className="muted" style={{ padding: '4px 14px 12px', fontSize: 12 }}>
              Ordningen uppifrån och ner är ranken. Dra hästarna eller använd ▲▼. A, B och C skrivs in på hästens rad i dokumentet. Procenten är din vinstchans; +/− jämför den med spelprocenten.
            </div>
          </aside>
        </div>
        </>
      )}
    </main>
  );
}
