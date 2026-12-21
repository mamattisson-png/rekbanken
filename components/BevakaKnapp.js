'use client';
import { useEffect, useState } from 'react';
import { arBevakad, bevaka, slutaBevaka } from '@/lib/bevakning';

// Stjärnan på hästkortet
export default function BevakaKnapp({ kort, hast }) {
  const [pa, setPa] = useState(null);
  const [fel, setFel] = useState('');
  useEffect(() => { if (kort) arBevakad(kort).then(setPa); }, [kort]);
  if (pa === null) return null;
  async function vaxla() {
    setFel('');
    const ny = !pa; setPa(ny);
    const { error } = ny ? await bevaka(kort, hast) : await slutaBevaka(kort);
    if (error) { setPa(!ny); setFel(/relation|does not exist|schema cache/i.test(error.message) ? 'Kör supabase/bevakning.sql i Supabase först.' : error.message); }
  }
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
      <button type="button" className="btn alt" onClick={vaxla} aria-pressed={pa}
        style={pa ? { background: '#fdf0e3', borderColor: '#e8833a', color: '#8a3b0a' } : undefined}>
        {pa ? '★ Bevakas' : '☆ Bevaka'}
      </button>
      {fel && <span style={{ fontSize: 12, color: '#8b1d1d', marginTop: 4 }}>{fel}</span>}
    </span>
  );
}
