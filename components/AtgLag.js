'use client';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// Användarens egna lag på ATG Tillsammans. Sparas på kontot (user_metadata), så listan följer med mellan enheter.
const lagId = (t) => (String(t || '').match(/tillsammans\/lagsida\/(\d+)/) || String(t || '').trim().match(/^(\d{2,})$/) || [])[1];

export default function AtgLag() {
  const [lag, setLag] = useState(null);
  const [visa, setVisa] = useState(false);
  const [namn, setNamn] = useState('');
  const [lank, setLank] = useState('');
  const [fel, setFel] = useState('');
  useEffect(() => { supabase.auth.getUser().then(({ data }) => setLag(data.user?.user_metadata?.atg_lag || [])); }, []);
  const spara = async (ny) => { setLag(ny); await supabase.auth.updateUser({ data: { atg_lag: ny } }); };
  const laggTill = async (e) => {
    e.preventDefault();
    const id = lagId(lank);
    if (!id) return setFel('Klistra in länken till lagets sida på ATG. Den ser ut så här: atg.se/tillsammans/lagsida/123456');
    if (!namn.trim()) return setFel('Skriv lagets namn.');
    if (lag.some((l) => l.id === id)) return setFel('Laget finns redan i din lista.');
    await spara([...lag, { id, namn: namn.trim().slice(0, 40) }]);
    setNamn(''); setLank(''); setFel(''); setVisa(false);
  };
  if (lag === null) return null;
  return (
    <section className="card atg-lag">
      <div className="atg-lag-topp">
        <span className="atg-lag-ikon" aria-hidden><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.5"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 15.2c.8-.6 1.6-.9 2.5-.9 2 0 3.6 1.4 4 3.7"/></svg></span>
        <div className="atg-lag-text"><b>Dina lag på ATG</b><span>{lag.length ? 'Tryck på ett lag för att köpa en andel hos ATG.' : 'Spelar du i ett lag på ATG Tillsammans? Lägg till det här.'}</span></div>
        {!visa && <button type="button" className="atg-lag-ny" onClick={() => setVisa(true)}>+ Lägg till</button>}
      </div>
      {lag.length > 0 && (
        <div className="atg-lag-lista">
          {lag.map((l) => (
            <div key={l.id} className="atg-lag-rad">
              <a href={`https://www.atg.se/tillsammans/lagsida/${l.id}`} target="_blank" rel="noopener noreferrer"><b>{l.namn}</b><span>Köp andel ↗</span></a>
              <button type="button" className="atg-lag-bort" onClick={() => spara(lag.filter((x) => x.id !== l.id))} aria-label={`Ta bort ${l.namn}`}>×</button>
            </div>
          ))}
        </div>
      )}
      {visa && (
        <form className="atg-lag-form" onSubmit={laggTill}>
          <input placeholder="Lagets namn" value={namn} onChange={(e) => setNamn(e.target.value)} />
          <input placeholder="Länk till laget på ATG" value={lank} onChange={(e) => setLank(e.target.value)} />
          <button className="btn" type="submit">Spara</button>
          <button className="btn alt" type="button" onClick={() => { setVisa(false); setFel(''); }}>Avbryt</button>
          <small className="muted">Öppna laget på atg.se och kopiera adressen, eller skriv bara lagets nummer.</small>
          {fel && <div className="msg err">{fel}</div>}
        </form>
      )}
    </section>
  );
}
