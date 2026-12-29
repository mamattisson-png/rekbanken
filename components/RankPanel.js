'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { mall, tillState, andraIText, rankOrdning, placeraIOrdning, tolka } from '@/lib/anteckning';
import { betygFor, fmtProcent } from '@/lib/rek';
import { sparaAnteckning } from '@/lib/sparaAnteckning';
import { TIPS_GRANS } from '@/components/OmgangInsikter';
import { useDragRank } from '@/lib/dragRank';

// Rankningen för en avdelning på Omgång – samma som panelen i Ny rek, och sparas automatiskt
const GF = { A: '#2f5a46', B: '#c98a4b', C: '#8b3a3a' };
const lika = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});

// Procent efter grupp: A väger tre gånger så tungt som C, B dubbelt. Summan blir 100.
function fordela(ny, pre) {
  const vikt = { A: 3, B: 2, C: 1 };
  const tot = ny.reduce((t, x) => t + (vikt[x.g] || 0), 0);
  const ut = ny.map((x) => ({ nr: x.nr, p: tot ? Math.floor(((vikt[x.g] || 0) / tot) * 100) : 0 }));
  let rest = tot ? 100 - ut.reduce((t, x) => t + x.p, 0) : 0;
  for (let i = 0; rest > 0 && ut.length; i = (i + 1) % ut.length, rest--) ut[i].p++;
  const u = {}; ut.forEach((y) => { if (y.p) u[pre + y.nr] = y.p; });
  return u;
}
const utanStrukna = (o) => o.filter((x) => !x.h.struken);

export default function RankPanel({ spel, avd, date, bana, mobil, onSkriv }) {
  const [text, setText] = useState(null);
  const [rank, setRank] = useState({});
  const [procent, setProcent] = useState({});
  const [last, setLast] = useState(''); // varför panelen är låst
  const [status, setStatus] = useState('');
  const [meny, setMeny] = useState(null);
  const andrad = useRef(false);
  const egenPct = useRef(new Set()); // avdelningar där han har skrivit egna procent; där räknas de inte om

  useEffect(() => {
    if (!spel?.id) return;
    andrad.current = false; setText(null); setStatus(''); setLast('');
    supabase.from('anteckningar').select('text, meta').eq('game_id', spel.id).maybeSingle().then(({ data }) => {
      const t = data?.text || mall(spel);
      setText(t); setRank(data?.meta?.rank || {}); setProcent(data?.meta?.procent || {});
      try {
        const u = JSON.parse(localStorage.getItem('utkast2:' + spel.id) || 'null');
        // Ett utkast utan egen text, rankning eller procent (bara den tomma mallen) räknas inte
        const tomt = u && !Object.keys(u.rank || {}).length && !Object.keys(u.procent || {}).length
          && !tolka(u.text || '', spel).some((r) => String(r.comment || '').trim());
        if (tomt) localStorage.removeItem('utkast2:' + spel.id);
        else if (u && (!data || u.text !== data.text || !lika(u.rank, data.meta?.rank) || !lika(u.procent, data.meta?.procent))) setLast('Du har osparade ändringar i skrivläget för den här omgången. Spara där först, så går rankningen att ändra här.');
      } catch {}
    });
  }, [spel?.id]); // inte hela spel-objektet: det byts varannan minut när startlistan uppdateras

  // Spara automatiskt en stund efter senaste ändringen
  useEffect(() => {
    if (!andrad.current || text === null) return;
    setStatus('Sparar…');
    const t = setTimeout(async () => {
      const r = await sparaAnteckning({ spel, spelId: spel.id, date, bana, text, rank, procent });
      setStatus(r.error || 'Sparat');
    }, 900);
    return () => clearTimeout(t);
  }, [text, rank, procent]);

  // Panelen kan visa en annan avdelning än startlistan bredvid; den följer med när du byter avdelning i listan
  const [visa, setVisa] = useState(avd);
  const [allaEj, setAllaEj] = useState(false);
  useEffect(() => { setVisa(avd); }, [avd, spel?.id]);
  const lopp = spel?.lopp?.[visa] || spel?.lopp?.[avd];
  const st = useMemo(() => (spel && text !== null ? tillState(text, spel) : null), [spel, text]);
  // Strukna hästar lyfts ur rankningen och visas längst ner som strukna, även om de var rankade
  const ordning = useMemo(() => utanStrukna(rankOrdning(lopp, st, rank)), [lopp, st, rank]);
  const varGrupp = useMemo(() => Object.fromEntries(rankOrdning(lopp, st, rank).filter((o) => o.h.struken).map((o) => [o.h.nr, o.g])), [lopp, st, rank]);
  const panelRef = useRef(null);
  const placeraRef = useRef(null);
  const drag = useDragRank({ rot: panelRef, onSlapp: (...a) => placeraRef.current?.(...a), nyckel: ordning.map((o) => o.g + o.h.nr).join(',') });
  // Startlistan på Omgång har egna A B C-knappar: panelen berättar vilken grupp varje häst ligger i
  // och tar emot klicken. Bara panelen bredvid listan (inte mobilens kopia) gör det, så det inte sparas dubbelt.
  useEffect(() => {
    if (mobil || !spel?.lopp || !st) return;
    const grupper = {};
    spel.lopp.forEach((l) => utanStrukna(rankOrdning(l, st, rank)).forEach((o) => { grupper[l.avd + ':' + o.h.nr] = o.g; }));
    window.dispatchEvent(new CustomEvent('rank-lage', { detail: { spelId: spel.id, grupper, last: !!last } }));
  }, [mobil, spel, st, rank, last]);
  useEffect(() => {
    if (mobil) return;
    const ta = (e) => {
      const { spelId, avd: a, nr, g } = e.detail || {};
      if (!spel || spelId !== spel.id) return;
      const l = spel.lopp.find((x) => x.avd === a);
      if (!l || !st) return;
      const o = utanStrukna(rankOrdning(l, st, rank));
      const nu = o.find((x) => x.h.nr === nr)?.g || null;
      placeraRef.current?.(nr, nu === g ? null : g, null, l, o);
    };
    window.addEventListener('rank-satt', ta);
    return () => window.removeEventListener('rank-satt', ta);
  }, [mobil, spel, st, rank]);
  useEffect(() => {
    if (mobil || last || !spel?.lopp || !st) return;
    const nyP = { ...procent }; let andr = false;
    for (const l of spel.lopp) {
      const pre = l.avd + ':';
      const strukna = l.hastar.filter((h) => h.struken && nyP[pre + h.nr]);
      if (!strukna.length) continue;
      andr = true;
      if (egenPct.current.has(l.avd)) { strukna.forEach((h) => delete nyP[pre + h.nr]); continue; }
      Object.keys(nyP).filter((k) => k.startsWith(pre)).forEach((k) => delete nyP[k]);
      Object.assign(nyP, fordela(utanStrukna(rankOrdning(l, st, rank)).map((o) => ({ nr: o.h.nr, g: o.g })), pre));
    }
    if (andr) { andrad.current = true; setProcent(nyP); }
  }, [mobil, last, spel, st, rank, procent]);
  if (!lopp || text === null) return <aside className="card pad muted">Hämtar rankningen…</aside>;

  const ejRankade = lopp.hastar.filter((h) => !h.struken && !ordning.some((o) => o.h.nr === h.nr)).sort((a, b) => a.nr - b.nr);
  const strukna = lopp.hastar.filter((h) => h.struken).sort((a, b) => a.nr - b.nr);
  const pct = (nr) => procent[lopp.avd + ':' + nr] || 0;
  const summa = ordning.reduce((t, o) => t + pct(o.h.nr), 0);
  const andra = (fn) => { if (last) return; andrad.current = true; fn(); };

  function placera(nr, g, foreNr, iLopp = lopp, iOrdning = ordning) {
    andra(() => {
      const a = iLopp.avd, pre = a + ':';
      const ny = placeraIOrdning(iOrdning, nr, g, foreNr);
      setRank((x) => { const ut = Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith(pre))); ny.forEach((o, i) => { ut[pre + o.nr] = i + 1; }); return ut; });
      const gammal = iOrdning.find((o) => o.h.nr === nr)?.g || null;
      if (gammal !== g) setText((t) => andraIText(t, a, nr, 'betyg', g ? betygFor(g) : null));
      if (egenPct.current.has(a)) {
        if (!g) setProcent((x) => { const u = { ...x }; delete u[pre + nr]; return u; });
      } else {
        // Procenten fylls i av sig själv när han rankar på Omgång: A väger tre gånger så tungt som C, B dubbelt
        setProcent((x) => ({ ...Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith(pre))), ...fordela(ny, pre) }));
      }
    });
    setMeny(null);
  }
  placeraRef.current = placera;
  const upp = (i) => { const o = ordning[i], f = ordning[i - 1]; if (!f) return; if (f.g === o.g) placera(o.h.nr, o.g, f.h.nr); else placera(o.h.nr, f.g, null); };
  const ner = (i) => { const o = ordning[i], n = ordning[i + 1]; if (!n) return; if (n.g !== o.g) return placera(o.h.nr, n.g, n.h.nr); const e = ordning[i + 2]; placera(o.h.nr, o.g, e && e.g === o.g ? e.h.nr : null); };
  const sattPct = (nr, v) => andra(() => { egenPct.current.add(lopp.avd); setProcent((x) => ({ ...x, [lopp.avd + ":" + nr]: Math.max(0, Math.min(100, Math.round(Number(v) || 0))) })); });

  return (
    <aside ref={panelRef} className="card" style={{ overflow: 'visible', position: mobil ? 'static' : 'sticky', top: 76, borderRadius: mobil ? '0 0 14px 14px' : undefined }}>
      {drag.mal && <div className="rank-mal" style={{ top: drag.mal.y }} />}
      {!mobil && (
        <div style={{ background: '#16352a', color: '#fff', padding: '12px 16px', borderRadius: '14px 14px 0 0' }}>
          {spel.lopp.length > 1 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {spel.lopp.map((l, i) => (
                <button key={l.avd} onClick={() => setVisa(i)} title={i === avd ? 'Samma avdelning som listan' : 'Visa bara rankningen för avdelning ' + l.avd}
                  style={{ font: 'inherit', fontSize: 13, fontWeight: 600, width: 32, height: 32, borderRadius: 16, cursor: 'pointer', padding: 0,
                    border: '1px solid ' + (i === avd && i !== visa ? '#e8833a' : '#4a6b5e'), background: i === visa ? '#e8833a' : 'transparent', color: i === visa ? '#1c1f1d' : '#c9d6cf' }}>
                  {l.avd}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, letterSpacing: '.08em', textTransform: 'uppercase', color: '#a9c2b6', fontWeight: 700 }}>Din rankning</div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{lopp.titel} <span style={{ fontWeight: 400, fontSize: 13, color: '#c9d6cf' }}>{[lopp.distans && `${lopp.distans} m`, lopp.startmetod].filter(Boolean).join(' · ')}</span></div>
          </div>
          <Link href={`/?date=${date}&game=${encodeURIComponent(spel.id)}&lage=skriv`} onClick={(e) => { if (onSkriv) { e.preventDefault(); onSkriv(); } }} style={{ color: '#fff', fontSize: 13, fontWeight: 600, border: '1px solid rgba(255,255,255,.35)', borderRadius: 18, padding: '6px 12px', textDecoration: 'none' }}>Skrivläge</Link>
          </div>
        </div>
      )}
      {mobil && spel.lopp.length > 1 && (
        <div style={{ background: '#16352a', padding: '10px 14px 2px' }}>
          {spel.lopp.length > 1 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              {spel.lopp.map((l, i) => (
                <button key={l.avd} onClick={() => setVisa(i)} title={i === avd ? 'Samma avdelning som listan' : 'Visa bara rankningen för avdelning ' + l.avd}
                  style={{ font: 'inherit', fontSize: 13, fontWeight: 600, width: 32, height: 32, borderRadius: 16, cursor: 'pointer', padding: 0,
                    border: '1px solid ' + (i === avd && i !== visa ? '#e8833a' : '#4a6b5e'), background: i === visa ? '#e8833a' : 'transparent', color: i === visa ? '#1c1f1d' : '#c9d6cf' }}>
                  {l.avd}
                </button>
              ))}
            </div>
          )}
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 15, paddingBottom: 8 }}>{lopp.titel}</div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', background: summa === 100 ? '#eef5f0' : '#fdf3ea', fontSize: 13, fontWeight: 600, color: summa === 100 ? '#16352a' : '#8a3b0a' }}>
        Summa {summa} %
        <div style={{ flex: 1, height: 5, background: '#ebe8df', borderRadius: 3, overflow: 'hidden' }}><div style={{ width: Math.min(100, summa) + '%', height: '100%', background: summa === 100 ? '#16352a' : '#e8833a' }} /></div>
        <span>{summa === 100 ? 'Klart' : summa < 100 ? `${100 - summa} % kvar` : `${summa - 100} % för mycket`}</span>
      </div>
      {last && (
        <div className="msg" style={{ margin: '10px 12px 0', fontSize: 13 }}>
          {last}
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <Link href={`/?game=${encodeURIComponent(spel.id)}${date ? '&date=' + date : ''}&lage=skriv`} onClick={(e) => { if (onSkriv) { e.preventDefault(); onSkriv(); } }} className="btn alt" style={{ padding: '5px 10px', fontSize: 12.5 }}>Skrivläge</Link>
            <button type="button" className="btn alt" style={{ padding: '5px 10px', fontSize: 12.5 }}
              onClick={() => { if (confirm('Släng de osparade ändringarna i skrivläget och ranka här i stället?')) { localStorage.removeItem('utkast2:' + spel.id); setLast(''); } }}>
              Släng utkastet och ranka här
            </button>
          </div>
        </div>
      )}
      <div className="rankrad rubrikrad" style={{ padding: '8px 16px 4px' }}>
        <span style={{ width: 24 }}>Rank</span><span style={{ width: 18 }} /><span style={{ flex: 1 }}>Häst</span><span className="r-rubrik-spel" style={{ width: 44, textAlign: 'right' }}>Spelad</span><span style={{ width: 52, textAlign: 'center' }}>Din %</span><span style={{ width: 34, textAlign: 'center' }}>Värde</span><span className="r-rubrik-pil" style={{ width: 22 }} />
      </div>
      <div style={{ padding: '0 10px 10px' }}>
        {['A', 'B', 'C'].map((g) => {
          const rr = ordning.map((o, i) => ({ o, i })).filter(({ o }) => o.g === g);
          return (
            <div key={g} data-zon={g} style={{ marginTop: 6, border: '1px solid #ebe8df', borderRadius: 10, overflow: 'visible' }}>
              <div style={{ background: GF[g], color: '#fff', fontWeight: 800, fontSize: 13, padding: '4px 10px', display: 'flex', borderRadius: '9px 9px 0 0' }}><span style={{ flex: 1 }}>{g}</span><span>{rr.reduce((t, { o }) => t + pct(o.h.nr), 0)} %</span></div>
              {!rr.length && <div className="muted" style={{ fontSize: 12, padding: '6px 10px' }}>Tryck {g} under Ej rankade för att lägga till.</div>}
              {rr.map(({ o, i }, j) => {
                const p = pct(o.h.nr), kant = p && o.h.spelprocent != null ? Math.round(p - o.h.spelprocent) : null;
                return (
                  <div key={o.h.nr} data-rad={o.h.nr} {...(last ? {} : drag.rad(o.h.nr))} className={'rankrad rank-rad' + (drag.flyttad === o.h.nr ? ' flyttad' : '')} style={{ borderTop: j ? '1px solid #f1efe8' : 0, padding: '0 6px', position: 'relative', opacity: drag.dras?.nr === o.h.nr ? 0.25 : 1 }}>
                    {!last && <span aria-hidden="true" className="r-grepp">⋮⋮</span>}
                    <button className="r-rank" style={{ background: GF[g] }} onClick={() => setMeny(meny === o.h.nr ? null : o.h.nr)} aria-label={`Rank ${i + 1}, flytta ${o.h.name}`} disabled={!!last}>{i + 1}</button>
                    {meny === o.h.nr && (
                      <div className="card" style={{ position: 'absolute', top: 30, left: 4, zIndex: 20, padding: 6, display: 'flex', gap: 4, boxShadow: '0 8px 20px rgba(0,0,0,.15)' }}>
                        {['A', 'B', 'C'].filter((x) => x !== g).map((x) => <button key={x} className="rankgrupp" style={{ width: 'auto', padding: '0 10px' }} onClick={() => placera(o.h.nr, x, null)}>Till {x}</button>)}
                        <button className="rankgrupp" style={{ width: 'auto', padding: '0 10px' }} onClick={() => placera(o.h.nr, null)}>Ta bort</button>
                      </div>
                    )}
                    <span className="r-nr">{o.h.nr}</span>
                    <span className="r-hast">
                      <Link draggable={false} href={'/hast/' + encodeURIComponent(o.h.name)} className="r-namn" style={{ textDecoration: 'none', color: '#1c1f1d' }}>{o.h.name}</Link>
                      <span className="r-spel">{o.h.spelprocent != null ? fmtProcent(o.h.spelprocent) : ''}</span>
                    </span>
                    <span className="r-pct"><input type="number" inputMode="numeric" min={0} max={100} value={p || ''} disabled={!!last} onChange={(e) => sattPct(o.h.nr, e.target.value)} aria-label={'Din procent för ' + o.h.name} /></span>
                    <span className="r-varde" style={{ background: kant == null ? 'transparent' : kant >= 0 ? '#dcefe3' : '#f6dddd', color: kant == null ? '#8a8576' : kant >= 0 ? '#14532d' : '#8b1d1d' }}>{kant == null ? '' : (kant > 0 ? '+' : '') + kant}</span>
                    <span className="r-pilar">
                      <button onClick={() => { upp(i); drag.blinka(o.h.nr); }} disabled={i === 0 || !!last} aria-label="Upp">▲</button>
                      <button onClick={() => { ner(i); drag.blinka(o.h.nr); }} disabled={i === ordning.length - 1 || !!last} aria-label="Ner">▼</button>
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
        {(() => {
          // Hästar du tror mer på än spelarna: i den här avdelningen, och hur många i övriga
          const kord = (l) => l.hastar.some((h) => h.resultat && !h.struken);
          const tror = (l) => kord(l) ? [] : l.hastar.filter((h) => !h.struken && h.spelprocent != null && (procent[l.avd + ':' + h.nr] || 0) - h.spelprocent >= TIPS_GRANS)
            .map((h) => ({ h, p: procent[l.avd + ':' + h.nr], v: Math.round(procent[l.avd + ':' + h.nr] - h.spelprocent) })).sort((a, b) => b.v - a.v);
          const har = tror(lopp);
          const andra = spel.lopp.map((l, i) => ({ l, i, n: tror(l).length })).filter((x) => x.l !== lopp && x.n);
          if (!har.length && !andra.length) return null;
          return (
            <div className="rk-tror">
              <div className="rk-tror-h"><span className="rk-tror-ikon">↗</span>{har.length ? `Du tror mer på ${har.length} ${har.length === 1 ? 'häst' : 'hästar'} än spelet` : 'Du tror mer än spelet i andra avdelningar'}</div>
              {har.map(({ h, p, v }) => (
                <div key={h.nr} className="rk-tror-r"><b>{h.nr} {h.name}</b><span>din {p} % · spelad {fmtProcent(h.spelprocent)}</span><i>+{v}</i></div>
              ))}
              {andra.length > 0 && <div className="rk-tror-andra">Även i {andra.map((x, k) => <button key={x.i} type="button" onClick={() => setVisa(x.i)}>{x.l.titel.replace(/^.*-/, 'avd ')} ({x.n}){k < andra.length - 1 ? ',' : ''}</button>)}</div>}
            </div>
          );
        })()}
        {ejRankade.length > 0 && (
          <div style={{ marginTop: 10 }} data-zon="ej">
            <div className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', padding: '0 4px 4px' }}>Ej rankade <span className="rk-antal">{ejRankade.length}</span></div>
            {(allaEj || ejRankade.length <= 4 ? ejRankade : [...ejRankade].sort((a, b) => (b.spelprocent || 0) - (a.spelprocent || 0)).slice(0, 3)).map((h) => (
              <div key={h.nr} data-rad={h.nr} {...(last ? {} : drag.rad(h.nr))} className="rankrad rank-rad" style={{ borderTop: '1px solid #f1efe8', opacity: drag.dras?.nr === h.nr ? 0.25 : 1 }}>
                {!last && <span aria-hidden="true" className="r-grepp">⋮⋮</span>}
                <span className="r-nr">{h.nr}</span>
                <span className="r-hast">
                  <span className="r-namn">{h.name}</span>
                  <span className="r-spel">{h.spelprocent != null ? fmtProcent(h.spelprocent) : ''}</span>
                </span>
                {['A', 'B', 'C'].map((g) => <button key={g} className="rankgrupp" onClick={() => placera(h.nr, g, null)} disabled={!!last} aria-label={`Lägg ${h.name} i ${g}`}>{g}</button>)}
              </div>
            ))}
            {ejRankade.length > 4 && <button type="button" className="rk-visa-alla" onClick={() => setAllaEj(!allaEj)}>{allaEj ? 'Visa färre' : `Visa alla ${ejRankade.length}`}</button>}
          </div>
        )}
        {strukna.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', padding: '0 4px 4px' }}>Strukna</div>
            {strukna.map((h) => (
              <div key={h.nr} className="rankrad rank-rad" style={{ borderTop: '1px solid #f1efe8' }}>
                <span className="r-nr" style={{ opacity: 0.45 }}>{h.nr}</span>
                <span className="r-namn" style={{ textDecoration: 'line-through', opacity: 0.45 }}>{h.name}</span>
                {varGrupp[h.nr] && <span className="r-var" title="Hästen var rankad innan den ströks">var {varGrupp[h.nr]}</span>}
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 12 }} className="muted">
          <span style={{ flex: 1 }}>{status || 'Ändringar sparas automatiskt.'}</span>
          {mobil && <Link href={`/ny?date=${date}&game=${encodeURIComponent(spel.id)}`} className="btn alt" style={{ minHeight: 34, fontSize: 13 }}>Skrivläge</Link>}
        </div>
      </div>
    </aside>
  );
}
