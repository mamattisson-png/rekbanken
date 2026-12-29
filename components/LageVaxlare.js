'use client';
import Link from 'next/link';

// Växlar mellan att titta på omgången och att skriva rekar, med samma dag, spel och avdelning
export default function LageVaxlare({ lage, date, game, avd }) {
  const q = `?date=${date}${game ? '&game=' + encodeURIComponent(game) : ''}${avd ? '&avd=' + avd : ''}`;
  return (
    <div className="lage-vax" role="tablist" aria-label="Läge">
      <Link href={'/' + q} role="tab" aria-selected={lage === 'titta'} className={lage === 'titta' ? 'on' : ''}>Titta</Link>
      <Link href={'/ny' + q} role="tab" aria-selected={lage === 'skriv'} className={lage === 'skriv' ? 'on' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg>Skriv rekar
      </Link>
    </div>
  );
}
