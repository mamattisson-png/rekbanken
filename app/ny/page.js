'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { tolka, BETYG, tillState, tillText } from '@/lib/anteckning';

const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

export default function Anteckningar() {
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [st, setSt] = useState(null);
  const [status, setStatus] = useState('');
  const [fel, setFel] = useState('');
  const [busy, setBusy] = useState(false);
  const [sparad, setSparad] = useState(null); // tid för senaste sparning
  const laddat = useRef(false);

  useEffect(() => {
    setSpelLista(null); setSpelId(null); setSpel(null); setFel('');
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      if (d.error) { setFel(d.error); setSpelLista([]); return; }
      setSpelLista(d.spel);
      if (d.spel.length) setSpelId(d.spel[0].id);
    }).catch((e) => { setFel(String(e)); setSpelLista([]); });
  }, [date]);

  useEffect(() => {
    if (!spelId) return;
    laddat.current = false;
    setSpel(null); setSt(null); setStatus(''); setSparad(null);
    (async () => {
      const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((x) => x.json());
      if (r.error) { setFel(r.error); return; }
      setSpel(r);
      const { data } = await supabase.from('anteckningar').select('text, updated_at').eq('game_id', spelId).maybeSingle();
      const utkast = localStorage.getItem('utkast:' + spelId);
      if (utkast && (!data || utkast !== data.text)) { setSt(tillState(utkast, r)); setStatus('Osparat utkast återställt'); }
      else if (data) { setSt(tillState(data.text, r)); setSparad(data.updated_at); }
      else setSt(tillState('', r));
      laddat.current = true;
    })();
  }, [spelId]);

  const text = useMemo(() => (spel && st ? tillText(st, spel) : ''), [st, spel]);
  useEffect(() => {
    if (laddat.current && spelId && text) localStorage.setItem('utkast:' + spelId, text);
  }, [text, spelId]);

  const rader = useMemo(() => (spel && text ? tolka(text, spel) : []), [text, spel]);

  const andraHast = (avd, nr, falt, varde) =>
    setSt((s) => ({ ...s, [avd]: { ...s[avd], hastar: { ...s[avd].hastar, [nr]: { ...s[avd].hastar[nr], [falt]: varde } } } }));
  const andraNot = (avd, varde) => setSt((s) => ({ ...s, [avd]: { ...s[avd], not: varde } }));

  async function spara() {
    if (!spel) return;
    setBusy(true); setStatus('');
    const vald = spelLista.find((s) => s.id === spelId);
    const source = 'app:' + spelId;
    const { error: e1 } = await supabase.from('anteckningar').upsert(
      { game_id: spelId, race_date: date, track: vald?.bana || null, text, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,game_id' }
    );
    if (e1) { setBusy(false); setStatus('Kunde inte spara: ' + e1.message); return; }
    // Behåll resultat som redan hämtats
    const { data: gamla } = await supabase.from('reks').select('horse_key, result').eq('source', source);
    const res = Object.fromEntries((gamla || []).filter((g) => g.result).map((g) => [g.horse_key, g.result]));
    await supabase.from('reks').delete().eq('source', source);
    const nya = rader.map((r) => ({ ...r, race_date: date, source, result: null }));
    let fel2 = null;
    if (nya.length) {
      const { data: ins, error } = await supabase.from('reks').insert(nya).select('id, horse_key');
      fel2 = error;
      for (const x of ins || []) if (res[x.horse_key]) await supabase.from('reks').update({ result: res[x.horse_key] }).eq('id', x.id);
    }
    setBusy(false);
    if (fel2) { setStatus('Anteckningen sparades men inte rekarna: ' + fel2.message); return; }
    localStorage.removeItem('utkast:' + spelId);
    setSparad(new Date().toISOString());
    setStatus(`Sparat · ${nya.length} rekar`);
  }

  function aterstall() {
    if (!spel || !window.confirm('Tömma alla fält? Det du skrivit försvinner om du inte sparat.')) return;
    setSt(tillState('', spel));
  }

  return (
    <main style={{ maxWidth: 1000 }}>
      <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">Anteckningar</div>
          <h1>Skriv rekar</h1>
        </div>
      </div>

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

      {spel && st && (
        <>
          {spel.lopp.map((l) => (
            <section key={l.avd} className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
              <div style={{ padding: '12px 18px', background: '#16352a', color: '#fff', fontWeight: 600 }}>
                {l.titel} <span style={{ fontWeight: 400, color: '#c9d6cf' }}>· {[l.bana, l.loppNr && `Lopp ${l.loppNr}`, l.distans && `${l.distans} m`, l.startmetod, klock(l.start)].filter(Boolean).join(' · ')}</span>
              </div>
              {l.hastar.map((h) => {
                const v = st[l.avd].hastar[h.nr] || {};
                return (
                  <div key={h.nr} className="row" style={{ alignItems: 'center', gap: 12, padding: '10px 18px', opacity: h.struken ? 0.45 : 1 }}>
                    <div className="nr" style={{ width: 30, height: 30, fontSize: 14 }}>{h.nr}</div>
                    <div style={{ width: 190, flex: 'none' }}>
                      <div style={{ fontWeight: 600, textDecoration: h.struken ? 'line-through' : 'none' }}>{h.name}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{[h.spar && `Spår ${h.spar}`, h.kusk].filter(Boolean).join(' · ')}</div>
                    </div>
                    <textarea
                      value={v.kommentar || ''}
                      onChange={(e) => andraHast(l.avd, h.nr, 'kommentar', e.target.value)}
                      onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); spara(); } }}
                      rows={Math.max(1, (v.kommentar || '').split('\n').length)}
                      placeholder="Kommentar…"
                      style={{ flex: '1 1 260px', minWidth: 0, resize: 'none', padding: '8px 10px', fontSize: 15, lineHeight: 1.45 }}
                    />
                    <div className="flex" style={{ gap: 4, flex: 'none' }}>
                      {BETYG.map((b) => (
                        <button key={b} type="button" title={b}
                          className={'tag tag-' + b.toLowerCase()}
                          onClick={() => andraHast(l.avd, h.nr, 'betyg', v.betyg === b ? null : b)}
                          style={{ border: v.betyg === b ? '2px solid currentColor' : '2px solid transparent', opacity: v.betyg && v.betyg !== b ? 0.35 : 1, cursor: 'pointer', fontSize: 12, padding: '6px 9px', minHeight: 32 }}>
                          {b}
                        </button>
                      ))}
                    </div>
                    <select value={v.rank || ''} onChange={(e) => andraHast(l.avd, h.nr, 'rank', e.target.value ? Number(e.target.value) : null)}
                      aria-label={'Rank för ' + h.name} style={{ width: 92, flex: 'none', padding: '7px 8px', fontSize: 14 }}>
                      <option value="">Rank</option>
                      {Array.from({ length: 15 }, (_, i) => <option key={i + 1} value={i + 1}>Rank {i + 1}</option>)}
                    </select>
                  </div>
                );
              })}
              <div style={{ padding: '10px 18px 14px', background: '#faf9f6' }}>
                <textarea value={st[l.avd].not} onChange={(e) => andraNot(l.avd, e.target.value)}
                  rows={Math.max(2, st[l.avd].not.split('\n').length)}
                  placeholder="Om loppet: spetsstrid, upplägg… Nämner du en häst vid namn läggs texten till på dess rek."
                  style={{ resize: 'vertical', fontSize: 15, lineHeight: 1.5 }} />
              </div>
            </section>
          ))}
          <div className="card" style={{ position: 'sticky', bottom: 12, marginTop: 16, padding: '12px 16px', display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 4px 18px rgba(0,0,0,.08)' }}>
            <div className="flex">
              <button className="btn" onClick={spara} disabled={busy}>{busy ? 'Sparar…' : 'Spara'}</button>
              <button className="btn alt" onClick={aterstall}>Töm</button>
            </div>
            <span className="muted" style={{ fontSize: 14 }}>
              {rader.length} hästar med rek · {status || (sparad ? 'Senast sparad ' + new Date(sparad).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : 'Inte sparad än · Ctrl+S sparar')}
            </span>
          </div>
        </>
      )}
    </main>
  );
}
