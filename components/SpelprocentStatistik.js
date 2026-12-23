'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { bokstav } from '@/lib/rek';

// Hur ofta hästar vinner beroende på hur mycket de var spelade, och hur dina A-hästar gick mot spelarna.
// Bygger på spelprocenten som travdatabasen sparar för lopp i V-spelen.
const GRUPPER = { 1: 'Spelade under 5 %', 2: 'Spelade 5–10 %', 3: 'Spelade 10–20 %', 4: 'Spelade 20–40 %', 5: 'Spelade 40 % eller mer' };
const pr = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function Stapel({ namn, starter, segrar }) {
  const p = pr(segrar, starter);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderTop: '1px solid #ebe8df', fontSize: 14 }}>
      <div style={{ width: 190, fontWeight: 600 }}>{namn}</div>
      <div style={{ flex: 1, height: 10, background: '#ebe8df', borderRadius: 6, overflow: 'hidden' }}><div className="stapel" style={{ width: `${Math.min(100, p)}%`, height: '100%', background: '#16352a' }} /></div>
      <div style={{ width: 70, textAlign: 'right' }}><b>{p} %</b></div>
      <div className="muted" style={{ width: 110, textAlign: 'right', fontSize: 13 }}>{starter.toLocaleString('sv-SE')} starter</div>
    </div>
  );
}

export default function SpelprocentStatistik() {
  const [alla, setAlla] = useState(null);
  const [mina, setMina] = useState(null);
  useEffect(() => {
    supabase.from('spelprocent_statistik').select('*').then(({ data, error }) => setAlla(error ? [] : (data || []).sort((a, b) => a.grupp - b.grupp)));
    (async () => {
      const fran = new Date(Date.now() - 365 * 864e5).toLocaleDateString('sv-SE');
      const { data: reks } = await supabase.from('reks').select('horse_kort, race_date, rating').is('forfattare', null).gte('race_date', fran).limit(5000);
      const a = (reks || []).filter((r) => bokstav(r.rating) === 'A' && r.horse_kort);
      const kort = [...new Set(a.map((r) => r.horse_kort))];
      const karta = new Map();
      for (let i = 0; i < kort.length; i += 25) {
        const { data, error } = await supabase.from('trav_starter').select('hast_kort, datum, spelprocent, plats, struken, res')
          .in('hast_kort', kort.slice(i, i + 25)).not('spelprocent', 'is', null).limit(1000);
        if (error) return setMina([]);
        for (const s of data || []) karta.set(s.hast_kort + '|' + s.datum, s);
      }
      const hink = { 'A-hästar spelade under 10 %': [0, 0], 'A-hästar spelade 10–30 %': [0, 0], 'A-hästar spelade över 30 %': [0, 0] };
      for (const r of a) {
        const s = karta.get(r.horse_kort + '|' + r.race_date);
        if (!s || s.struken || !s.res) continue;
        const k = s.spelprocent < 10 ? 'A-hästar spelade under 10 %' : s.spelprocent <= 30 ? 'A-hästar spelade 10–30 %' : 'A-hästar spelade över 30 %';
        hink[k][0]++; if (s.plats === 1) hink[k][1]++;
      }
      setMina(Object.entries(hink).map(([namn, [starter, segrar]]) => ({ namn, starter, segrar })));
    })().catch(() => setMina([]));
  }, []);
  if (!alla?.length) return null;
  return (
    <section className="card pad" style={{ marginTop: 24 }}>
      <div style={{ fontWeight: 700, fontSize: 18 }}>Spelarna mot resultatet</div>
      <p className="muted" style={{ marginTop: 4 }}>Hur ofta hästar i V-spelen vinner beroende på hur många procent av spelarna som hade dem, senaste året.</p>
      {alla.map((g) => <Stapel key={g.grupp} namn={GRUPPER[g.grupp]} starter={g.starter} segrar={g.segrar} />)}
      {mina?.some((m) => m.starter) && (
        <>
          <div style={{ fontWeight: 700, marginTop: 18 }}>Dina A-hästar mot spelarna</div>
          <p className="muted" style={{ marginTop: 2 }}>Hur ofta hästarna du gav A vann, uppdelat på hur mycket de var spelade.</p>
          {mina.filter((m) => m.starter).map((m) => <Stapel key={m.namn} {...m} />)}
        </>
      )}
    </section>
  );
}
