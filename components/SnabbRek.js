'use client';
import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { betygFor } from '@/lib/rek';

// Skriv en rek om bara den här hästen, direkt på hästkortet. Har hästen ett lopp kopplas reken till det.
export default function SnabbRek({ hast, nasta, stang, sparad }) {
  const [text, setText] = useState('');
  const [betyg, setBetyg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fel, setFel] = useState('');
  const lopp = nasta && !nasta.struken ? nasta : null;
  const idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

  async function spara() {
    if (!text.trim() && !betyg) { setFel('Skriv något eller välj A, B eller C.'); return; }
    setBusy(true); setFel('');
    const rad = {
      horse: hast, comment: text.trim(), rating: betygFor(betyg), rank: null, tags: [],
      race_date: lopp?.datum || idag, race: lopp?.avd || null, track: lopp?.bana || null,
      start_nr: lopp?.nr || null, spar: lopp?.spar || null, distans: lopp?.distans || null, startmetod: lopp?.startmetod || null,
      source: 'hast:' + (lopp?.gameId || idag), result: null
    };
    const { error } = await supabase.from('reks').insert(rad);
    setBusy(false);
    if (error) { setFel('Kunde inte spara: ' + error.message); return; }
    sparad?.();
  }

  return (
    <section className="card pad snabbrek">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, fontSize: 17 }}>Rek om {hast}</div>
        <span className="muted" style={{ fontSize: 13 }}>{lopp ? `Sparas till ${lopp.bana} ${lopp.avd}` : 'Sparas med dagens datum, utan lopp'}</span>
      </div>
      <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Vad tänker du om hästen?" rows={3} />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        {['A', 'B', 'C'].map((g) => (
          <button key={g} type="button" onClick={() => setBetyg(betyg === g ? null : g)} className={'snabb-betyg ' + g + (betyg === g ? ' on' : '')}>{g}</button>
        ))}
        <span className="muted" style={{ fontSize: 12.5 }}>A stark · B intressant · C varning</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button type="button" className="btn" style={{ background: 'transparent', color: 'inherit', border: '1px solid #e0dccf' }} onClick={stang}>Avbryt</button>
          <button type="button" className="btn orange" disabled={busy} onClick={spara}>{busy ? 'Sparar…' : 'Spara rek'}</button>
        </span>
      </div>
      {fel && <div className="msg err" style={{ marginTop: 10 }}>{fel}</div>}
    </section>
  );
}
