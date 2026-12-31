'use client';
import { useEffect, useRef, useState } from 'react';

// Liten i-knapp med förklaring: visas när man trycker (mobil) eller pekar (dator). Stängs vid tryck utanför.
export default function Info({ t, hoger = false }) {
  const [vis, setVis] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!vis) return;
    const stang = (e) => { if (!ref.current?.contains(e.target)) setVis(false); };
    document.addEventListener('pointerdown', stang);
    return () => document.removeEventListener('pointerdown', stang);
  }, [vis]);
  return (
    <span className="hk2-info-w info-w" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="hk2-info" aria-label="Förklaring" aria-expanded={vis} onClick={() => setVis((x) => !x)}>i</button>
      {vis && <span className={'hk2-info-text' + (hoger ? ' info-hoger' : '')} role="note">{t}</span>}
    </span>
  );
}
