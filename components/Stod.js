'use client';
import { useEffect, useState } from 'react';

// Frivilligt bidrag till driften via Swish. Inget i appen låses bakom bidrag.
const NUMMER = '0739229241';
const VISAT = '073-922 92 41';
const swishLank = () => 'swish://payment?data=' + encodeURIComponent(JSON.stringify({
  version: 1, payee: { value: NUMMER }, message: { value: 'Rekbanken', editable: true }
}));

export default function Stod() {
  const [mobil, setMobil] = useState(false);
  const [kopierat, setKopierat] = useState(false);
  useEffect(() => { setMobil(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)); }, []);
  const kopiera = async () => { try { await navigator.clipboard.writeText(NUMMER); setKopierat(true); setTimeout(() => setKopierat(false), 2000); } catch {} };
  return (
    <section id="stod" className="card pad stod">
      <b>☕ Bjud på kaffe</b>
      <p className="muted" style={{ margin: '4px 0 12px' }}>
        Rekbanken är gratis, men databasen och utvecklingen kostar runt 600 kr i månaden.
        Vill du hjälpa till att hålla den igång går det bra att swisha valfritt belopp. Allt i appen fungerar lika bra utan.
      </p>
      <div className="flex" style={{ alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {mobil && <a className="btn" href={swishLank()}>Swisha ett bidrag</a>}
        <span>Swish: <b style={{ fontVariantNumeric: 'tabular-nums' }}>{VISAT}</b></span>
        <button type="button" className="btn alt" onClick={kopiera}>{kopierat ? 'Kopierat ✓' : 'Kopiera numret'}</button>
      </div>
      <p className="muted" style={{ margin: '10px 0 0', fontSize: 13 }}>Skriv gärna "Rekbanken" i meddelandet. Tack!</p>
    </section>
  );
}
