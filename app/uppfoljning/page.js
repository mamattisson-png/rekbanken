'use client';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { raknaUppfoljning } from '@/lib/uppfoljning';
import BedomningFacit from '@/components/BedomningFacit';
import TipsFacit from '@/components/TipsFacit';
import MinaSystem from '@/components/MinaSystem';
import AnalysFlikar from '@/components/AnalysFlikar';
import { ratingClass, bokstav, fmtOdds } from '@/lib/rek';

const datumText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
const DOM = { trff: { background: '#16352a', color: '#fff' }, nara: { background: '#dcefe3', color: '#14532d' }, skrall: { background: '#fde7d3', color: '#8a3b0a' } };
const pill = { fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: 12, flex: 'none' };

function Res({ h }) {
  if (h.struken) return <span style={{ ...pill, background: '#ecebe6', color: '#5b6b63' }}>struken</span>;
  if (!h.resultat) return <span style={{ ...pill, background: '#f4f2ec', color: '#8a958f' }}>–</span>;
  const p = h.plats;
  const s = p === 1 ? { background: '#16352a', color: '#fff' } : p && p <= 3 ? { background: '#dcefe3', color: '#14532d' } : /galopp|disk/.test(h.resultat) ? { background: '#fbdada', color: '#8b1d1d' } : { background: '#ecebe6', color: '#3d4a44' };
  return <span style={{ ...pill, ...s, minWidth: 56, textAlign: 'center' }}>{p ? `${p}:a` : h.resultat}</span>;
}

function Tal({ varde, text, mork }) {
  return (
    <div className="card" style={{ padding: '16px 18px', ...(mork ? { background: '#16352a', borderColor: '#16352a' } : {}) }}>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 32, fontWeight: 700, color: mork ? '#e8833a' : '#14532d' }}>{varde}</div>
      <div style={{ fontSize: 14, color: mork ? '#c9d6cf' : '#5b6b63' }}>{text}</div>
    </div>
  );
}

export default function Uppfoljning() {
  const [omgangar, setOmgangar] = useState(null);
  const [valt, setValt] = useState(null);
  const [spel, setSpel] = useState(null);
  const [vy, setVy] = useState('rankade');
  const [fel, setFel] = useState('');

  useEffect(() => {
    supabase.from('anteckningar').select('game_id, race_date, track, text, meta').order('race_date', { ascending: false }).limit(60)
      .then(({ data }) => {
        setOmgangar(data || []);
        const q = new URLSearchParams(window.location.search).get('game');
        const idag = new Date().toLocaleDateString('sv-SE');
        const forsta = (data || []).find((a) => a.game_id === q) || (data || []).find((a) => a.race_date <= idag) || (data || [])[0];
        if (forsta) setValt(forsta.game_id);
      });
  }, []);

  const ant = omgangar?.find((a) => a.game_id === valt);
  useEffect(() => {
    if (!valt) return;
    const url = `/uppfoljning?game=${encodeURIComponent(valt)}`;
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, '', url);
  }, [valt]);
  useEffect(() => {
    if (!valt) return;
    setSpel(null); setFel('');
    fetch('/api/atg/omgang?game=' + encodeURIComponent(valt)).then((r) => r.json()).then((d) => (d.error ? setFel(d.error) : setSpel(d))).catch((e) => setFel(String(e)));
  }, [valt]);

  const u = useMemo(() => (spel && ant ? raknaUppfoljning(spel, ant) : null), [spel, ant]);

  if (omgangar && omgangar.length === 0) return <main><AnalysFlikar /><h1>Mina system</h1><MinaSystem /><BedomningFacit /><TipsFacit /><p className="muted">Inga omgångar sparade i Ny rek än.</p></main>;

  return (
    <main style={{ maxWidth: 1216 }}><AnalysFlikar />
      <h1 style={{ marginTop: 4 }}>Mina system</h1>
      <p className="muted" style={{ margin: "6px 0 0" }}>Först hur analysen och tipsarna har träffat över alla omgångar. Längre ner kan du välja en omgång och se hur dina rekar gick.</p>

      <h2 className="upp-del">Över alla omgångar</h2>
      <MinaSystem /><BedomningFacit /><TipsFacit />

      <div className="upp-omg">
        <div>
          <h2 className="upp-del" style={{ margin: 0 }}>Dina rekar omgång för omgång</h2>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 22, fontWeight: 700, color: '#16352a', marginTop: 4 }}>{spel && ant ? `${spel.typ} ${ant.track || spel.lopp[0]?.bana || ''} · ${datumText(ant.race_date)}` : ''}</div>
        </div>
        <div className="flex">
          <select value={valt || ''} onChange={(e) => setValt(e.target.value)} aria-label="Omgång" style={{ width: 'auto', minWidth: 230 }}>
            {(omgangar || []).map((a) => <option key={a.game_id} value={a.game_id}>{a.game_id.split('_')[0]} {a.track || ''} · {a.race_date}</option>)}
          </select>
          {valt && <a className="btn orange" href={`/stream?game=${encodeURIComponent(valt)}&vy=upp`} target="_blank" rel="noreferrer">Visa i stream-läget</a>}
        </div>
      </div>
      {fel && <div className="msg err" style={{ marginTop: 16 }}>{fel}</div>}
      {!u && !fel && <div className="muted" style={{ marginTop: 20 }}>Hämtar resultat…</div>}

      {u && (
        <>
          {(() => { let ut = null; try { ut = localStorage.getItem('utkast2:' + valt); } catch {} return ut ? (
            <div className="msg" style={{ marginTop: 16, background: '#fdf0e3', color: '#8a3b0a' }}>
              Du har ändringar i Skriv rekar för den här omgången som inte är sparade. Uppföljningen visar bara det som är sparat.{' '}
              <Link href={`/ny?game=${encodeURIComponent(valt)}&date=${ant?.race_date || ''}`} style={{ fontWeight: 700 }}>Öppna och tryck Spara →</Link>
            </div>) : null; })()}
          {u.klara === 0 && <div className="msg" style={{ marginTop: 16 }}>Loppen är inte körda än. Resultaten fylls i när de är klara, ladda om sidan efter sista avdelningen.</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 18 }}>
            <Tal mork varde={u.r1.av ? `${u.r1.vann} av ${u.r1.av}` : '–'} text="avdelningar där Rank 1 vann" />
            <Tal varde={u.klara ? `${u.topp3rank.ja} av ${u.klara}` : '–'} text="vinnare fanns bland Rank 1–3" />
            <Tal varde={u.stark.av ? `${u.stark.topp} av ${u.stark.av}` : '–'} text="A-hästar topp 3" />
            <Tal varde={u.skrallar.length} text={u.skrallar.length ? `skräll utan rek (${u.skrallar.map((s) => s.titel + (s.odds ? ', ' + fmtOdds(s.odds) : '')).join('; ')})` : 'skrällar utan rek'} />
          </div>

          <div className="flex" style={{ justifyContent: 'space-between', margin: '22px 0 10px' }}>
            <h2 style={{ margin: 0, fontSize: 20, color: '#16352a' }}>Avdelning för avdelning</h2>
            <div className="flex">
              {[['rankade', 'Bara rankade'], ['alla', 'Alla med rek']].map(([v, t]) => (
                <button key={v} className={'chip' + (vy === v ? ' on' : '')} style={{ minHeight: 36 }} onClick={() => setVy(v)}>{t}</button>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14 }}>
            {u.avd.map((a) => {
              const rader = a.med.filter((h) => vy === 'alla' || h.rank);
              return (
                <section key={a.avd} className="card" style={{ overflow: 'hidden' }}>
                  <div className="flex" style={{ justifyContent: 'space-between', padding: '12px 16px', background: '#faf9f6', borderBottom: '1px solid #ebe8df' }}>
                    <div><b>{a.titel}</b> <span className="muted" style={{ fontSize: 13 }}>{[a.distans && `${a.distans} m`, a.startmetod].filter(Boolean).join(' · ')}</span></div>
                    {a.dom && <span style={{ ...pill, ...DOM[a.domTyp] }}>{a.dom}</span>}
                  </div>
                  {a.vinnare && (
                    <div style={{ padding: '10px 16px', fontSize: 14, borderBottom: '1px solid #ebe8df' }}>
                      Vinnare: <Link href={'/hast/' + encodeURIComponent(a.vinnare.name)}><b>{a.vinnare.nr} {a.vinnare.name}</b></Link>
                      {a.vinnare.odds ? <span className="muted"> · {fmtOdds(a.vinnare.odds)}</span> : null}
                    </div>
                  )}
                  {rader.length === 0 && <div className="row muted" style={{ fontSize: 14 }}>{vy === 'rankade' ? 'Ingen rank i avdelningen.' : 'Inga rekar i avdelningen.'}</div>}
                  {rader.map((h) => (
                    <div key={h.nr} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 16px', borderBottom: '1px solid #f1efe8' }}>
                      <span style={{ width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 14, flex: 'none',
                        ...(h.rank === 1 ? { background: '#e8833a', color: '#1c1f1d' } : h.rank ? { background: '#16352a', color: '#fff' } : { background: '#ecebe6', color: '#5b6b63' }) }}>{h.rank || '–'}</span>
                      <Link href={'/hast/' + encodeURIComponent(h.name)} style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: 'none' }}>{h.nr} {h.name}</Link>
                      {h.betyg && <span className={ratingClass(h.betyg)}>{bokstav(h.betyg)}</span>}
                      <Res h={h} />
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
