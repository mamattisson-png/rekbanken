'use client';
import { useEffect, useState } from 'react';
import { stodsPush, arIos, fristaende, lasNotisLage, slaPaNotiser, slaAvNotiser, andraMinuter, testNotis } from '@/lib/push';

// Notis när ett värdespel fortfarande håller en stund före start, då oddset har hunnit sätta sig
export default function VardeNotis() {
  const [lage, setLage] = useState(undefined); // undefined = laddar, null = av, { minuter } = på
  const [kan, setKan] = useState(true);
  const [ios, setIos] = useState(false);
  const [msg, setMsg] = useState('');
  const [jobbar, setJobbar] = useState(false);
  const [minuter, setMinuter] = useState(60);

  useEffect(() => {
    setKan(stodsPush());
    setIos(arIos() && !fristaende());
    lasNotisLage().then((l) => { setLage(l); if (l) setMinuter(l.minuter); }).catch(() => setLage(null));
  }, []);

  const kor = async (f) => { setJobbar(true); setMsg(''); try { await f(); } catch (e) { setMsg(e.message); } setJobbar(false); };

  if (!kan) return (
    <div className="card pad vn-ruta muted">
      🔔 {ios ? <>Notiser på iPhone: tryck på Dela ⬆ i Safari, välj <b>Lägg till på hemskärmen</b> och öppna Rekbanken därifrån. Då kan du slå på notiser här.</> : 'Den här webbläsaren kan inte ta emot notiser. Prova Chrome, Edge, Firefox eller Safari.'}
    </div>
  );
  if (lage === undefined) return null;

  return (
    <div className="card pad vn-ruta">
      {!lage ? (
        <div className="vn-rad">
          <span>🔔 Få en notis när ett värdespel fortfarande håller</span>
          <select value={minuter} onChange={(e) => setMinuter(+e.target.value)} aria-label="Hur långt före start">
            <option value={60}>60 min före start</option>
            <option value={30}>30 min före start</option>
          </select>
          <button className="btn" disabled={jobbar} onClick={() => kor(async () => { await slaPaNotiser(minuter); setLage({ minuter }); setMsg('Klart. Den här enheten får notiser.'); })}>{jobbar ? 'Slår på …' : 'Slå på'}</button>
        </div>
      ) : (
        <div className="vn-rad">
          <span>🔔 Notiser på för värdespel som håller</span>
          <select value={minuter} onChange={(e) => { const m = +e.target.value; setMinuter(m); kor(() => andraMinuter(m)); }} aria-label="Hur långt före start">
            <option value={60}>60 min före start</option>
            <option value={30}>30 min före start</option>
          </select>
          <button className="btn alt" disabled={jobbar} onClick={() => kor(testNotis)}>Testa</button>
          <button className="btn alt" disabled={jobbar} onClick={() => kor(async () => { await slaAvNotiser(); setLage(null); setMsg('Notiserna är avstängda på den här enheten.'); })}>Stäng av</button>
        </div>
      )}
      <div className="muted vn-not">Gäller den här enheten. Slå på i varje telefon eller dator där du vill ha notiserna.</div>
      {msg && <div className="msg" style={{ marginTop: 8 }}>{msg}</div>}
    </div>
  );
}
