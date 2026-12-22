'use client';
import { useState } from 'react';
import { rekBild, delaEllerLaddaNer } from '@/lib/delaBild';
import { lasStreamInst } from '@/lib/streamInst';

// Knapp "Dela som bild" med förhandsvisning
export default function DelaRek({ hast, rek }) {
  const [bild, setBild] = useState(null);
  const [blob, setBlob] = useState(null);
  const [status, setStatus] = useState('');
  const filnamn = `${hast} rek.png`.replace(/[^a-zåäöA-ZÅÄÖ0-9 ._-]/g, '');

  async function oppna() {
    setStatus('Skapar bild…');
    const inst = await lasStreamInst().catch(() => ({}));
    const b = await rekBild({ hast, rek, inst });
    setBlob(b); setBild(URL.createObjectURL(b)); setStatus('');
  }
  async function dela() {
    const r = await delaEllerLaddaNer(blob, filnamn, `${hast} – rek`);
    setStatus(r === 'delad' ? 'Delad' : r === 'nedladdad' ? 'Nedladdad' : '');
  }
  async function kopiera() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); setStatus('Kopierad – klistra in i Discord eller X'); }
    catch { setStatus('Kopiering stöds inte här – använd Ladda ner'); }
  }
  const stang = () => { if (bild) URL.revokeObjectURL(bild); setBild(null); setBlob(null); setStatus(''); };

  return (
    <>
      <button onClick={oppna} style={{ background: 'none', border: 0, color: '#16352a', fontSize: 13, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>{status && !bild ? status : 'Dela som bild'}</button>
      {bild && (
        <div onClick={stang} style={{ position: 'fixed', inset: 0, background: 'rgba(10,20,15,.6)', zIndex: 100, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} className="card pad" style={{ maxWidth: 440, width: '100%', display: 'grid', gap: 12 }}>
            <img src={bild} alt={`Bild av reken om ${hast}`} style={{ width: '100%', borderRadius: 10, display: 'block' }} />
            <div className="flex" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={dela}>{typeof navigator !== 'undefined' && navigator.canShare ? 'Dela' : 'Ladda ner'}</button>
              {typeof ClipboardItem !== 'undefined' && <button className="btn alt" onClick={kopiera}>Kopiera bild</button>}
              <button className="btn alt" onClick={stang}>Stäng</button>
            </div>
            {status && <div className="muted" style={{ textAlign: 'center', fontSize: 13 }}>{status}</div>}
            <div className="muted" style={{ textAlign: 'center', fontSize: 12 }}>Namn och färg kommer från Inställningar (stream-läget).</div>
          </div>
        </div>
      )}
    </>
  );
}
