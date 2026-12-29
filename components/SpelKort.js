'use client';
import { useState } from 'react';

const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');

// Dagens spel som kort, sorterade på starttid. Avgjorda spel döljs bakom en knapp när de är fler än ett.
export default function SpelKort({ spelLista, spelId, onValj }) {
  const [visaKlara, setVisaKlara] = useState(false);
  if (!spelLista?.length) return null;
  const klaraN = spelLista.filter((s) => s.status === 'results' && s.id !== spelId).length;
  return (
    <>
      {klaraN > 1 && !visaKlara && <button type="button" className="spel-kort spel-klara" onClick={() => setVisaKlara(true)}>{klaraN} klara ›</button>}
      {[...spelLista].sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')))
        .filter((s) => visaKlara || s.id === spelId || s.status !== 'results' || klaraN < 2)
        .map((s) => {
          const klar = s.status === 'results', pagar = s.status === 'ongoing';
          return (
            <button key={s.id} type="button" className={'spel-kort' + (s.id === spelId ? ' on' : '') + (klar ? ' klar' : '')} onClick={() => onValj(s.id)}>
              <span className="spel-tid">{s.start ? klock(s.start) : '–'}</span>
              <span className={'spel-typ typ-' + String(s.typ || '').toLowerCase()}>{s.typ}</span>
              <span className="spel-bana">{s.bana}</span>
              {(klar || pagar) && <span className={'spel-status' + (pagar ? ' pagar' : '')}>{klar ? 'Klar' : 'Pågår'}</span>}
            </button>
          );
        })}
    </>
  );
}
