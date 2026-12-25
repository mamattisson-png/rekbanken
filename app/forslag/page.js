'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { FORSLAG } from '@/lib/forslag';

const VAL = [
  { v: 'ja', t: 'Ja', bg: '#dcefe3', fg: '#14532d' },
  { v: 'delvis', t: 'Delvis', bg: '#fde7d3', fg: '#8a3b0a' },
  { v: 'nej', t: 'Nej', bg: '#fbdada', fg: '#8b1d1d' }
];

export default function Forslag() {
  const [beslut, setBeslut] = useState({});
  const [utkast, setUtkast] = useState({});
  const [status, setStatus] = useState('');
  const [fel, setFel] = useState('');

  useEffect(() => {
    supabase.from('forslag_beslut').select('forslag_id, beslut, kommentar, updated_at').then(({ data, error }) => {
      if (error) return setFel('Tabellen för beslut finns inte än – kör SQL-filen supabase/forslag.sql i Supabase (SQL Editor).');
      // Senaste beslutet per förslag gäller, oavsett vem som sparade det
      const senaste = {};
      for (const b of data || []) if (!senaste[b.forslag_id] || b.updated_at > senaste[b.forslag_id].updated_at) senaste[b.forslag_id] = b;
      setBeslut(senaste);
    });
  }, []);

  async function spara(id, val, kommentar) {
    const { data: s } = await supabase.auth.getSession();
    const rad = { user_id: s.session.user.id, forslag_id: id, beslut: val, kommentar: kommentar ?? beslut[id]?.kommentar ?? null, updated_at: new Date().toISOString() };
    setBeslut((x) => ({ ...x, [id]: rad }));
    const { error } = await supabase.from('forslag_beslut').upsert(rad, { onConflict: 'user_id,forslag_id' });
    setStatus(error ? 'Kunde inte spara: ' + error.message : 'Sparat ' + new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }));
  }

  const kvar = FORSLAG.filter((f) => f.status !== 'klart' && !beslut[f.id]).length;
  // Byggda förslag visas i en hopfälld lista i en vecka, sedan försvinner de
  const veckaSedan = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  // Nej flyttar förslaget till papperskorgen i två dagar, sedan försvinner det
  const tvaDagarSedan = Date.now() - 2 * 864e5;
  const ar = (f, v) => beslut[f.id]?.beslut === v;
  const oppna = FORSLAG.filter((f) => f.status !== 'klart' && !ar(f, 'nej'));
  const korg = FORSLAG.filter((f) => f.status !== 'klart' && ar(f, 'nej') && new Date(beslut[f.id].updated_at || 0).getTime() >= tvaDagarSedan);
  const [visaKorg, setVisaKorg] = useState(false);
  async function angra(id) {
    setBeslut((x) => { const y = { ...x }; delete y[id]; return y; });
    const { error } = await supabase.from('forslag_beslut').delete().eq('forslag_id', id);
    setStatus(error ? 'Kunde inte ångra: ' + error.message : 'Förslaget är tillbaka i listan');
  }
  const nyligen = FORSLAG.filter((f) => f.status === 'klart' && (f.byggt || '') >= veckaSedan);
  const [visaByggda, setVisaByggda] = useState(false);

  return (
    <main style={{ maxWidth: 880 }}><Tillbaka />
      <div className="eyebrow">Förslag</div>
      <h1>Vad ska Rekbanken få härnäst?</h1>
      <p className="muted" style={{ fontSize: 15 }}>
        Välj <b>Ja</b>, <b>Delvis</b> (med dina ändringar) eller <b>Nej</b> för varje förslag. Det du väljer sparas direkt och blir underlaget för nästa uppdatering.
        {kvar > 0 ? ` ${kvar} förslag väntar på ditt svar.` : ' Du har svarat på alla förslag.'}
      </p>
      {fel && <div className="card pad" style={{ background: '#fde7d3', color: '#8a3b0a', marginTop: 12 }}>{fel}</div>}
      {status && <div className="muted" style={{ marginTop: 8 }}>{status}</div>}

      <div style={{ display: 'grid', gap: 14, marginTop: 18 }}>
        {oppna.map((f, i) => {
          const b = beslut[f.id];
          const klart = f.status === 'klart';
          const k = utkast[f.id] ?? b?.kommentar ?? '';
          return (
            <section key={f.id} className="card pad" style={{ opacity: klart ? 0.75 : 1 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <span style={{ width: 34, height: 34, borderRadius: '50%', background: '#16352a', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, flex: 'none' }}>{i + 1}</span>
                <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 18 }}>{f.titel}</div>
                  <div className="flex" style={{ marginTop: 6 }}>
                    <span className="tag" style={{ background: f.typ === 'Design' ? '#fde7d3' : '#e3f0ff', color: f.typ === 'Design' ? '#8a3b0a' : '#1d4f91' }}>{f.typ}</span>
                    <span className="tag tag-neutral">{f.storlek}</span>
                    {klart && <span className="tag tag-stark">Redan byggt</span>}
                  </div>
                  <p style={{ margin: '10px 0 0', lineHeight: 1.55 }}>{f.text}</p>
                  <figure style={{ margin: '14px 0 0' }}>
                    <a href={`/forslag/${f.id}.png`} target="_blank" rel="noreferrer" title="Öppna bilden i full storlek">
                      <img src={`/forslag/${f.id}.png`} alt={'Skiss: ' + f.titel} loading="lazy"
                        onError={(e) => { const fig = e.currentTarget.closest('figure'); if (fig) fig.style.display = 'none'; }}
                        style={{ display: 'block', maxWidth: '100%', maxHeight: 360, borderRadius: 10, border: '1px solid #e6e2d6' }} />
                    </a>
                    <figcaption className="muted" style={{ fontSize: 12, marginTop: 6 }}>{klart ? 'Så ser det ut nu' : 'Skiss av förändringen · klicka för större bild'}</figcaption>
                  </figure>
                </div>
                {!klart && (
                  <div className="flex" style={{ flex: 'none' }}>
                    {VAL.map((v) => (
                      <button key={v.v} onClick={() => spara(f.id, v.v)}
                        style={{ font: 'inherit', fontWeight: 700, minHeight: 42, padding: '0 16px', borderRadius: 10, cursor: 'pointer',
                          border: '1px solid ' + (b?.beslut === v.v ? v.fg : '#cfcabd'), background: b?.beslut === v.v ? v.bg : '#fff', color: b?.beslut === v.v ? v.fg : '#3d4a44' }}>
                        {b?.beslut === v.v ? '✓ ' : ''}{v.t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!klart && (b?.beslut === 'delvis' || k) && (
                <div style={{ marginTop: 12, marginLeft: 48 }}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>{b?.beslut === 'delvis' ? 'Vad vill du ändra?' : 'Kommentar'}
                    <textarea rows={3} value={k} onChange={(e) => setUtkast((x) => ({ ...x, [f.id]: e.target.value }))}
                      placeholder="T.ex. bara på Omgång, inte i stream-läget" style={{ marginTop: 6 }} />
                  </label>
                  {utkast[f.id] != null && utkast[f.id] !== (b?.kommentar ?? '') && (
                    <button className="btn" style={{ marginTop: 8 }} onClick={() => { spara(f.id, b?.beslut || 'delvis', utkast[f.id]); setUtkast((x) => { const y = { ...x }; delete y[f.id]; return y; }); }}>Spara kommentaren</button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {korg.length > 0 && (
        <section className="card" style={{ marginTop: 22, overflow: 'hidden' }}>
          <button onClick={() => setVisaKorg((x) => !x)} aria-expanded={visaKorg}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '16px 22px', font: 'inherit', fontWeight: 700, fontSize: 16, background: '#fbeeee', border: 0, cursor: 'pointer', color: '#8b1d1d' }}>
            <span style={{ display: 'inline-block', transform: visaKorg ? 'rotate(90deg)' : 'none' }}>▶</span>
            Papperskorg ({korg.length})
            <span style={{ marginLeft: 'auto', fontWeight: 400, fontSize: 14, color: '#8b1d1d' }}>Förslag du sagt nej till ligger här i två dagar</span>
          </button>
          {visaKorg && korg.map((f) => {
            const kvarTim = Math.max(0, Math.ceil((new Date(beslut[f.id].updated_at).getTime() + 2 * 864e5 - Date.now()) / 36e5));
            return (
              <div key={f.id} style={{ display: 'flex', gap: 16, padding: '14px 22px', borderTop: '1px solid #f1e3e3', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: '#5b6b63', textDecoration: 'line-through' }}>{f.titel}</div>
                  <div className="muted" style={{ marginTop: 2 }}>Försvinner om {kvarTim > 24 ? Math.ceil(kvarTim / 24) + ' dagar' : kvarTim + ' tim'}</div>
                </div>
                <button className="btn alt" onClick={() => angra(f.id)}>Ångra nej</button>
              </div>
            );
          })}
        </section>
      )}

      {nyligen.length > 0 && (
        <section className="card" style={{ marginTop: 22, overflow: 'hidden' }}>
          <button onClick={() => setVisaByggda((x) => !x)} aria-expanded={visaByggda}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '16px 22px', font: 'inherit', fontWeight: 700, fontSize: 16, background: '#f4f2ec', border: 0, cursor: 'pointer', color: '#16352a' }}>
            <span style={{ display: 'inline-block', transform: visaByggda ? 'rotate(90deg)' : 'none' }}>▶</span>
            Byggt senaste veckan ({nyligen.length})
            <span className="muted" style={{ marginLeft: 'auto', fontWeight: 400 }}>Försvinner härifrån en vecka efter att de byggts</span>
          </button>
          {visaByggda && nyligen.map((f) => (
            <div key={f.id} style={{ display: 'flex', gap: 16, padding: '16px 22px', borderTop: '1px solid #ebe7dc', alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}>✓ {f.titel}</div>
                <div className="muted" style={{ marginTop: 4 }}>{f.text.replace(/\.$/, '')}. Byggt {new Date(f.byggt + 'T12:00').toLocaleDateString('sv-SE', { day: 'numeric', month: 'short' })}</div>
              </div>
              <a href={`/forslag/${f.id}.png`} target="_blank" rel="noreferrer"><img src={`/forslag/${f.id}.png`} alt={'Så ser det ut nu: ' + f.titel} style={{ maxHeight: 140, maxWidth: 240, objectFit: 'contain', borderRadius: 8, border: '1px solid #e6e2d6', display: 'block' }} /></a>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
