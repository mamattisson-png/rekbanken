'use client';
import { useEffect, useState } from 'react';

// Frivilligt bidrag till driften via Swish. Inget i appen låses bakom bidrag.
export const NUMMER = '0739229241';
const VISAT = '073-922 92 41';
export const swishLank = () => 'swish://payment?data=' + encodeURIComponent(JSON.stringify({
  version: 1, payee: { value: NUMMER }, message: { value: 'Rekbanken', editable: true }
}));
export const arMobil = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// Rutan som öppnas från kontomenyn på datorn: QR-kod att skanna med Swish i telefonen
export default function StodRuta({ onStang }) {
  const [qrFel, setQrFel] = useState(false);
  const [kopierat, setKopierat] = useState(false);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onStang(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onStang]);
  const kopiera = async () => { try { await navigator.clipboard.writeText(NUMMER); setKopierat(true); setTimeout(() => setKopierat(false), 2000); } catch {} };
  return (
    <div className="stod-bakgrund" onClick={onStang}>
      <div className="stod-ruta card pad" role="dialog" aria-modal="true" aria-label="Stötta projektet" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="stod-stang" onClick={onStang} aria-label="Stäng">×</button>
        <b style={{ fontSize: 18 }}>☕ Stötta projektet</b>
        <p className="muted" style={{ margin: '6px 0 14px' }}>
          Rekbanken är gratis och utan reklam, men databasen och utvecklingen kostar runt 600 kr i månaden. Vill du stötta projektet kan du bjuda på en kaffe eller swisha valfritt belopp. Allt i appen fungerar lika bra utan.
        </p>
        {!qrFel && <img className="stod-qr" src="/api/swish-qr" alt="QR-kod för Swish" onError={() => setQrFel(true)} />}
        <p className="muted" style={{ margin: '8px 0 12px', textAlign: 'center' }}>{qrFel ? 'Öppna Swish i telefonen och skicka till numret nedan.' : 'Skanna med Swish i telefonen. Numret och "Rekbanken" fylls i, du väljer beloppet.'}</p>
        <div className="flex" style={{ justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <span>Swish: <b style={{ fontVariantNumeric: 'tabular-nums' }}>{VISAT}</b></span>
          <button type="button" className="btn alt" onClick={kopiera}>{kopierat ? 'Kopierat ✓' : 'Kopiera'}</button>
        </div>
      </div>
    </div>
  );
}

// Visas en gång, första gången man är inloggad
export function Valkommen({ onStang }) {
  return (
    <div className="stod-bakgrund" onClick={onStang}>
      <div className="stod-ruta card pad valkommen" role="dialog" aria-modal="true" aria-label="Välkommen till Rekbanken" onClick={(e) => e.stopPropagation()}>
        <div className="valk-lag">Bara för inbjudna</div>
        <b style={{ fontSize: 22 }}>Välkommen in</b>
        <p style={{ margin: '10px 0 8px' }}>Grattis, du har fått tillgång till ett av de vassaste gratisverktygen för travspel.</p>
        <p className="muted" style={{ margin: '0 0 16px' }}>Rekbanken sprids bara mellan vänner. Du kan själv bjuda in några få under Inställningar, men tänk efter: ju färre som spelar på samma hästar, desto mer betalar de när de går in.</p>
        <button type="button" className="btn" style={{ width: '100%' }} onClick={onStang}>Sätt igång</button>
      </div>
    </div>
  );
}
