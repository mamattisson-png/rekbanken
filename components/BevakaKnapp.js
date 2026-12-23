'use client';
import { useEffect, useState } from 'react';
import { bevakning, bevaka, slutaBevaka, sparaNotering } from '@/lib/bevakning';

// Stjärnan på hästkortet, med en kort anteckning om varför hästen bevakas
export default function BevakaKnapp({ kort, hast }) {
  const [pa, setPa] = useState(null);
  const [notering, setNotering] = useState('');
  const [skriver, setSkriver] = useState(false);
  const [sparad, setSparad] = useState('');
  const [fel, setFel] = useState('');
  useEffect(() => {
    if (!kort) return;
    bevakning(kort).then((b) => { setPa(!!b); setNotering(b?.notering || ''); setSparad(b?.notering || ''); });
  }, [kort]);
  if (pa === null) return null;
  async function vaxla() {
    setFel('');
    const ny = !pa; setPa(ny);
    const { error } = ny ? await bevaka(kort, hast) : await slutaBevaka(kort);
    if (error) { setPa(!ny); setFel(/relation|does not exist|schema cache/i.test(error.message) ? 'Kör supabase/bevakning.sql i Supabase först.' : error.message); return; }
    if (ny) setSkriver(true); else { setNotering(''); setSparad(''); setSkriver(false); }
  }
  async function spara() {
    setSkriver(false);
    if (notering.trim() === sparad.trim()) return;
    const { error } = await sparaNotering(kort, notering);
    if (error) setFel(error.message); else setSparad(notering.trim());
  }
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, maxWidth: 320 }}>
      <button type="button" className="btn alt" onClick={vaxla} aria-pressed={pa}
        style={pa ? { background: '#fdf0e3', borderColor: '#e8833a', color: '#8a3b0a' } : undefined}>
        {pa ? '★ Bevakas' : '☆ Bevaka'}
      </button>
      {pa && skriver && (
        <input autoFocus value={notering} maxLength={140} onChange={(e) => setNotering(e.target.value)} onBlur={spara}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setNotering(sparad); setSkriver(false); } }}
          placeholder="Varför? T.ex. vänta in voltstart" aria-label="Anteckning om varför hästen bevakas"
          style={{ width: 260, fontSize: 13, padding: '7px 10px', borderRadius: 8, border: '1px solid #e8833a' }} />
      )}
      {pa && !skriver && (
        <button type="button" onClick={() => setSkriver(true)}
          style={{ background: 'none', border: 0, padding: 0, font: 'inherit', fontSize: 13, color: sparad ? '#8a3b0a' : '#5b6b63', cursor: 'pointer', textAlign: 'right', fontStyle: sparad ? 'italic' : 'normal' }}>
          {sparad ? `”${sparad}” ✎` : '✎ Skriv varför du bevakar'}
        </button>
      )}
      {fel && <span style={{ fontSize: 12, color: '#8b1d1d' }}>{fel}</span>}
    </span>
  );
}
