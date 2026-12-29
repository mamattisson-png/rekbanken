'use client';

// Två lägen på samma sida: översikten över omgången, och skrivläget med hela omgången som ett dokument
const LAGEN = {
  titta: { namn: 'Översikt', text: 'Hästar, odds och analys. Snabba rekar direkt på hästen.' },
  skriv: { namn: 'Skrivläge', text: 'Hela omgången som ett dokument, med mer plats att skriva.' }
};

export default function LageVaxlare({ lage, onByt }) {
  return (
    <div className="lage-rad">
      <div className="lage-vax" role="tablist" aria-label="Läge">
        <button type="button" role="tab" aria-selected={lage === 'titta'} className={lage === 'titta' ? 'on' : ''} onClick={() => onByt('titta')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>{LAGEN.titta.namn}
        </button>
        <button type="button" role="tab" aria-selected={lage === 'skriv'} className={lage === 'skriv' ? 'on' : ''} onClick={() => onByt('skriv')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></svg>{LAGEN.skriv.namn}
        </button>
      </div>
      <span className="lage-text">{LAGEN[lage].text}</span>
    </div>
  );
}
