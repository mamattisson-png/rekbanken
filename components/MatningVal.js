'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Hastighetsmätning, bara för Mattias: slår på eller av mätrutan som visar hur lång tid hämtningarna tar.
const AGARE = /^ma\.mattisson(\+[^@]*)?@gmail\.com$/i;

export default function MatningVal() {
  const [visa, setVisa] = useState(false);
  const [pa, setPa] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setVisa(AGARE.test(data?.session?.user?.email || ''))).catch(() => {});
    try { setPa(localStorage.getItem('matning') === '1'); } catch {}
  }, []);
  if (!visa) return null;
  const vaxla = () => {
    try { if (pa) localStorage.removeItem('matning'); else localStorage.setItem('matning', '1'); } catch {}
    window.location.reload();
  };
  return (
    <section className="card pad" style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ flex: 1 }}>
        <b style={{ fontSize: 17 }}>Hastighetsmätning</b>
        <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>Visar en ruta nere till vänster med hur lång tid varje hämtning tar. Syns bara för dig. Ladda om en sida för att mäta just den.</p>
      </div>
      <button type="button" className={pa ? 'btn' : 'btn alt'} onClick={vaxla}>{pa ? 'På · stäng av' : 'Slå på'}</button>
    </section>
  );
}
