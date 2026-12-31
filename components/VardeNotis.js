'use client';
import { useEffect, useState } from 'react';
import { stodsPush, arIos, fristaende, lasNotisLage, slaPaNotiser, slaAvNotiser, andraMinuter } from '@/lib/push';

const Klocka = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></svg>
);

// Notis när ett värdespel fortfarande håller en stund före spelstopp (då loppet startar). Gäller den enhet där den slås på.
export default function VardeNotis() {
  const [lage, setLage] = useState(undefined); // undefined = laddar, null = av, { minuter } = på
  const [kan, setKan] = useState(true);
  const [ios, setIos] = useState(false);
  const [fel, setFel] = useState('');
  const [jobbar, setJobbar] = useState(false);
  const [minuter, setMinuter] = useState(10);

  useEffect(() => {
    setKan(stodsPush());
    setIos(arIos() && !fristaende());
    lasNotisLage().then((l) => { setLage(l); if (l) setMinuter(l.minuter); }).catch(() => setLage(null));
  }, []);

  const vaxla = async () => {
    // Reglaget flyttas direkt. Registreringen sker i bakgrunden och reglaget går tillbaka om den misslyckas.
    const fore = lage;
    setJobbar(true); setFel('');
    setLage(fore ? null : { minuter });
    try {
      if (fore) await slaAvNotiser();
      else await slaPaNotiser(minuter);
    } catch (e) { setLage(fore); setFel(e.message); }
    setJobbar(false);
  };

  if (!kan && !ios) return null;
  if (lage === undefined && kan) return null;
  const pa = !!lage;

  return (
    <>
      <div className={'vn' + (pa ? ' pa' : '')} title="Gäller den här enheten">
        <span className="vn-ikon"><Klocka /></span>
        {kan ? (
          <span className="vn-text">
            Notis
            <select className="vn-min" value={minuter} aria-label="Hur långt före spelstopp"
              onChange={(e) => { const m = +e.target.value; setMinuter(m); if (pa) andraMinuter(m); }}>
              <option value={60}>60 min</option>
              <option value={30}>30 min</option>
              <option value={15}>15 min</option>
              <option value={10}>10 min</option>
            </select>
            före spelstopp
          </span>
        ) : (
          <span className="vn-text vn-ios">Lägg Rekbanken på hemskärmen för att få notiser</span>
        )}
        {kan && (
          <button type="button" role="switch" aria-checked={pa} aria-label="Notiser om värdespel" className="vn-brytare" aria-busy={jobbar} onClick={() => { if (!jobbar) vaxla(); }}>
            <span />
          </button>
        )}
      </div>
      {fel && <div className="msg err" style={{ margin: '-6px 0 14px' }}>{fel}</div>}
    </>
  );
}
