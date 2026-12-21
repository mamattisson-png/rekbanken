'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { fmtOdds, fmtProcent } from '@/lib/rek';
import { mall, tolka, BETYG, tillState, andraIText, avdVid, markeraStrukna, plockaRank, medRank, flyttaRank } from '@/lib/anteckning';

const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

export default function Anteckningar() {
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [text, setText] = useState('');
  const [rank, setRank] = useState({});
  const [avd, setAvd] = useState(1);
  const [status, setStatus] = useState('');
  const [fel, setFel] = useState('');
  const [busy, setBusy] = useState(false);
  const [sparad, setSparad] = useState(null);
  const [nyaStrukna, setNyaStrukna] = useState([]);
  const [sortering, setSortering] = useState('rank');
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
    setSpel(null); setText(''); setRank({}); setStatus(''); setSparad(null); setAvd(1);
    (async () => {
      const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((x) => x.json());
      if (r.error) { setFel(r.error); return; }
      setSpel(r);
      const { data } = await supabase.from('anteckningar').select('text, meta, updated_at').eq('game_id', spelId).maybeSingle();
      let utkast = null;
      try { utkast = JSON.parse(localStorage.getItem('utkast2:' + spelId) || 'null'); } catch {}
      const ladda = (t, metaRank) => {
        const p = plockaRank(t); // gamla texter kan ha [Rank N] i sig
        setText(markeraStrukna(p.text, r));
        setRank({ ...p.rank, ...(metaRank || {}) });
      };
      if (utkast && (!data || utkast.text !== data.text || JSON.stringify(utkast.rank) !== JSON.stringify(data.meta?.rank || {}))) { ladda(utkast.text, utkast.rank); setStatus('Osparat utkast återställt'); }
      else if (data) { ladda(data.text, data.meta?.rank); setSparad(data.updated_at); }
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
    if (laddat.current && spelId) localStorage.setItem('utkast2:' + spelId, JSON.stringify({ text, rank }));
  }, [text, rank, spelId]);

  const rader = useMemo(() => (spel ? medRank(tolka(text, spel), rank, spel) : []), [text, rank, spel]);
  const st = useMemo(() => (spel ? tillState(text, spel) : null), [text, spel]);
  const lopp = spel?.lopp.find((l) => l.avd === avd) || spel?.lopp[0];
  // Panelens ordning: rankade först (1, 2, 3…), sedan orankade i startnummerordning, strukna sist
  const panelHastar = useMemo(() => {
    if (!lopp || !st) return [];
    const r = (h) => rank[lopp.avd + ':' + h.nr];
    const lista = [...lopp.hastar];
    if (sortering === 'nr') return lista;
    return lista.sort((a, b) => (a.struken - b.struken) || ((r(a) ?? 99) - (r(b) ?? 99)) || (a.nr - b.nr));
  }, [lopp, st, rank, sortering]);

  const folj = () => { const el = ruta.current; if (el && spel) setAvd(avdVid(el.value, el.selectionStart)); };
  // Antal rankade hästar i en avdelning (null = hela omgången)
  const antalRank = (a) => Object.entries(rank).filter(([k, v]) => v && (a == null || k.startsWith(a + ':'))).length;
  function nollstall(alla) {
    const fraga = alla ? 'Ta bort all rank i hela omgången?' : `Ta bort all rank i ${lopp.titel}?`;
    if (!window.confirm(fraga + ' Det sparas först när du trycker Spara.')) return;
    setRank((x) => (alla ? {} : Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith(lopp.avd + ':')))));
  }

  const satt = (nr, typ, varde) => {
    if (typ === 'rank') setRank((x) => flyttaRank(x, lopp.avd, nr, varde));
    else setText((t) => andraIText(t, lopp.avd, nr, typ, varde));
  };

  async function spara() {
    if (!spel) return;
    setBusy(true); setStatus('');
    const vald = spelLista.find((s) => s.id === spelId);
    const source = 'app:' + spelId;
    const { error: e1 } = await supabase.from('anteckningar').upsert(
      { game_id: spelId, race_date: date, track: vald?.bana || null, text, meta: { rank }, updated_at: new Date().toISOString() },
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
          <button className={flik === 'panel' ? 'on' : ''} onClick={() => setFlik('panel')}>Bedömning och rank</button>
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
          <aside className="card nyrek-panel" style={{ flex: '1 1 340px', position: 'sticky', top: 12, maxHeight: 'calc(100vh - 24px)', overflow: 'auto' }}>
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
              <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 600 }}>{lopp.titel} <span style={{ fontWeight: 400, color: '#c9d6cf', fontSize: 13 }}>· {[lopp.distans && `${lopp.distans} m`, lopp.startmetod].filter(Boolean).join(' · ')}</span></span>
                <button onClick={() => setSortering((x) => (x === 'rank' ? 'nr' : 'rank'))}
                  style={{ font: 'inherit', fontSize: 12, background: 'transparent', color: '#c9d6cf', border: '1px solid #4a6b5e', borderRadius: 12, padding: '3px 9px', cursor: 'pointer' }}>
                  {sortering === 'rank' ? 'Sorterat på rank' : 'Sorterat på nummer'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button onClick={() => nollstall(false)} disabled={!antalRank(lopp.avd)}
                  style={{ font: 'inherit', fontSize: 12, background: 'transparent', color: '#f4f2ec', border: '1px solid #4a6b5e', borderRadius: 12, padding: '4px 10px', cursor: 'pointer', opacity: antalRank(lopp.avd) ? 1 : 0.4 }}>
                  Nollställ rank i {lopp.titel}
                </button>
                <button onClick={() => nollstall(true)} disabled={!antalRank(null)}
                  style={{ font: 'inherit', fontSize: 12, background: 'transparent', color: '#c9d6cf', border: '1px solid #4a6b5e', borderRadius: 12, padding: '4px 10px', cursor: 'pointer', opacity: antalRank(null) ? 1 : 0.4 }}>
                  Hela omgången
                </button>
              </div>
            </div>
            {panelHastar.map((h) => {
              const v = st[lopp.avd]?.hastar[h.nr] || {};
              return (
                <div key={h.nr} style={{ padding: '8px 14px', borderBottom: '1px solid #ebe8df', opacity: h.struken ? 0.4 : 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="nr" style={{ width: 24, height: 24, fontSize: 12, borderRadius: 6 }}>{h.nr}</span>
                    <span style={{ fontWeight: 600, fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: h.struken ? 'line-through' : 'none' }}>{h.name}{h.struken ? ' · struken' : ''}</span>
                    {(h.odds || h.spelprocent != null) && (
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#8a3b0a', whiteSpace: 'nowrap' }}>
                        {[h.odds && fmtOdds(h.odds), h.spelprocent != null && fmtProcent(h.spelprocent)].filter(Boolean).join(' · ')}
                      </span>
                    )}
                    <select value={rank[lopp.avd + ':' + h.nr] || ''} onChange={(e) => satt(h.nr, 'rank', e.target.value ? Number(e.target.value) : null)}
                      aria-label={'Rank för ' + h.name} style={{ width: 74, padding: '4px 6px', fontSize: 13 }}>
                      <option value="">Rank</option>
                      {Array.from({ length: 15 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                    </select>
                  </div>
                  <div className="flex" style={{ gap: 4, marginTop: 6, paddingLeft: 32 }}>
                    {BETYG.map((b) => (
                      <button key={b} type="button" className={'tag tag-' + b.toLowerCase()}
                        onClick={() => satt(h.nr, 'betyg', v.betyg === b ? null : b)}
                        style={{ border: v.betyg === b ? '2px solid currentColor' : '2px solid transparent', opacity: v.betyg && v.betyg !== b ? 0.35 : 1, cursor: 'pointer', fontSize: 11, padding: '4px 8px', minHeight: 28 }}>
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="muted" style={{ padding: '10px 14px', fontSize: 12 }}>
              Panelen följer avdelningen där markören står (i mobilen: välj avdelning med knapparna ovan). Bedömningen skrivs in på hästens rad. Ranken sparas bara här i panelen.
            </div>
          </aside>
        </div>
        </>
      )}
    </main>
  );
}
