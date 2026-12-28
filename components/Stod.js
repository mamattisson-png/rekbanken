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
      <div className="stod-ruta card pad" role="dialog" aria-modal="true" aria-label="Bjud på kaffe" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="stod-stang" onClick={onStang} aria-label="Stäng">×</button>
        <b style={{ fontSize: 18 }}>☕ Bjud på kaffe</b>
        <p className="muted" style={{ margin: '6px 0 14px' }}>
          Rekbanken är gratis, men databasen och utvecklingen kostar runt 600 kr i månaden. Vill du hjälpa till går det bra att swisha valfritt belopp. Allt i appen fungerar lika bra utan.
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
