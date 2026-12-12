'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { mall, tolka, sattToken, BETYG } from '@/lib/anteckning';

const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

export default function Anteckningar() {
  const [date, setDate] = useState(idag());
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [fel, setFel] = useState('');
  const [busy, setBusy] = useState(false);
  const [sparad, setSparad] = useState(null); // tid för senaste sparning
  const laddat = useRef(false);
  const ruta = useRef(null);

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
    setSpel(null); setText(''); setStatus(''); setSparad(null);
    (async () => {
      const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((x) => x.json());
      if (r.error) { setFel(r.error); return; }
      setSpel(r);
      const { data } = await supabase.from('anteckningar').select('text, updated_at').eq('game_id', spelId).maybeSingle();
      const utkast = localStorage.getItem('utkast:' + spelId);
      if (utkast && (!data || utkast !== data.text)) { setText(utkast); setStatus('Osparat utkast återställt'); }
      else if (data) { setText(data.text); setSparad(data.updated_at); }
      else setText(mall(r));
      laddat.current = true;
    })();
  }, [spelId]);

  useEffect(() => {
    if (laddat.current && spelId) localStorage.setItem('utkast:' + spelId, text);
  }, [text, spelId]);

  const rader = useMemo(() => (spel ? tolka(text, spel) : []), [text, spel]);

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

  function betyg(b, typ = 'betyg') {
    const el = ruta.current;
    if (!el) return;
    const pos = el.selectionStart;
    const start = text.lastIndexOf('\n', pos - 1) + 1;
    let slut = text.indexOf('\n', pos);
    if (slut === -1) slut = text.length;
    const ny = sattToken(text.slice(start, slut), typ, b);
    if (ny === null) { setStatus('Ställ markören på en hästs rad först'); return; }
    const t = text.slice(0, start) + ny + text.slice(slut);
    setText(t);
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = start + ny.length; });
  }

  function aterstall() {
    if (!spel || !window.confirm('Ersätta texten med en tom mall? Det du skrivit försvinner om du inte sparat.')) return;
    setText(mall(spel));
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

      {spel && (
        <section className="card" style={{ marginTop: 16, overflow: 'hidden' }}>
          <div className="flex" style={{ justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #ebe8df', background: '#faf9f6' }}>
            <span className="muted">
              Skriv efter ” - ” på hästens rad. Bedömning och rank: ställ markören på raden och välj, eller skriv [Stark] [Rank 2].
            </span>
            <span className="muted" style={{ fontSize: 13 }}>{rader.length} hästar med kommentar</span>
          </div>
          <div className="flex" style={{ padding: '10px 16px', borderBottom: '1px solid #ebe8df' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#3d4a44', marginRight: 4 }}>Bedömning på raden:</span>
            {BETYG.map((b) => (
              <button key={b} type="button" className={'tag tag-' + b.toLowerCase()} onMouseDown={(e) => e.preventDefault()} onClick={() => betyg(b)}
                style={{ border: 0, cursor: 'pointer', fontSize: 14, padding: '8px 14px', minHeight: 36 }}>{b}</button>
            ))}
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 12 }}>Rank
              <select value="" onChange={(e) => { betyg(Number(e.target.value), 'rank'); e.target.value = ''; }}
                style={{ width: 90, padding: '8px 10px', fontSize: 15 }}>
                <option value="">Välj</option>
                {Array.from({ length: 15 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                <option value="0">Ta bort</option>
              </select>
            </label>
          </div>
          <textarea
            ref={ruta}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); spara(); } }}
            spellCheck={false}
            style={{ border: 0, borderRadius: 0, minHeight: '70vh', fontSize: 16, lineHeight: 1.65, padding: '18px 20px', resize: 'vertical' }}
          />
          <div className="flex" style={{ padding: '12px 16px', borderTop: '1px solid #ebe8df', justifyContent: 'space-between' }}>
            <div className="flex">
              <button className="btn" onClick={spara} disabled={busy}>{busy ? 'Sparar…' : 'Spara'}</button>
              <button className="btn alt" onClick={aterstall}>Tom mall</button>
            </div>
            <span className="muted" style={{ fontSize: 14 }}>
              {status || (sparad ? 'Senast sparad ' + new Date(sparad).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) : 'Inte sparad än · Ctrl+S sparar')}
            </span>
          </div>
        </section>
      )}
    </main>
  );
}
