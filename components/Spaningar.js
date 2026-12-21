'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { FALT, FARDIGA, underlag, sok, villkorText, minaSpaningar, sparaSpaning, taBortSpaning } from '@/lib/spaning';
import { fmtDate } from '@/lib/rek';

const GRUPPER = ['Form', 'Nästa start', 'Byten', 'Mina rekar'];
const Plac = ({ h }) => (
  <span title={`${fmtDate(h.datum)} ${h.bana}`} style={{ display: 'inline-grid', placeItems: 'center', width: 22, height: 22, borderRadius: 11, fontSize: 11, fontWeight: 700,
    background: h.plats === 1 ? '#16352a' : h.plats && h.plats <= 3 ? '#a7d3b5' : '#ecebe6', color: h.plats === 1 ? '#fff' : '#1c1f1d' }}>{h.plats || (h.res === 'galopp' ? 'g' : '–')}</span>
);
const dag = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'numeric' });

function Villkor({ c, onAndra, onTaBort }) {
  const d = FALT[c.f];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fff', border: '1px solid #cfcabd', borderRadius: 10, padding: '4px 4px 4px 10px', fontSize: 14 }}>
      <b>{d.namn}</b>
      {d.typ === 'tal' && (
        <>
          <select value={c.op || d.op || '>='} onChange={(e) => onAndra({ ...c, op: e.target.value })} style={{ width: 'auto', minHeight: 30, padding: '0 6px' }}>
            <option value=">=">≥</option><option value="<=">≤</option>
          </select>
          <input type="number" value={c.v} onChange={(e) => onAndra({ ...c, v: e.target.value })} style={{ width: 64, minHeight: 30, padding: '0 6px' }} />
        </>
      )}
      {d.typ === 'val' && (
        <select value={c.v} onChange={(e) => onAndra({ ...c, v: e.target.value })} style={{ width: 'auto', minHeight: 30, padding: '0 6px' }}>
          {d.alt.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      )}
      {d.typ === 'text' && <input value={c.v} onChange={(e) => onAndra({ ...c, v: e.target.value })} placeholder={c.f === 'bana' ? 'Solvalla' : 'ord'} style={{ width: 120, minHeight: 30, padding: '0 6px' }} />}
      <button onClick={onTaBort} aria-label="Ta bort villkor" style={{ border: 0, background: 'none', cursor: 'pointer', color: '#5b6b63', fontSize: 16, padding: '0 6px' }}>×</button>
    </span>
  );
}

export default function Spaningar() {
  const [data, setData] = useState(null);
  const [fel, setFel] = useState('');
  const [mina, setMina] = useState([]);
  const [tabell, setTabell] = useState(true);
  const [valdId, setValdId] = useState('f:raka');
  const [utkast, setUtkast] = useState(null); // { id, namn, villkor } när man redigerar
  const [meny, setMeny] = useState(false);
  const [status, setStatus] = useState('');

  const laddaMina = () => minaSpaningar().then(({ lista, saknasTabell }) => { setMina(lista); setTabell(!saknasTabell); });
  useEffect(() => { underlag().then(setData).catch((e) => setFel(e.message)); laddaMina(); }, []);

  const egna = mina.filter((m) => m.villkor);
  const markt = (id) => !!mina.find((m) => m.id === id)?.pa_omgang;
  const vald = utkast || FARDIGA.find((f) => f.id === valdId) || egna.find((e) => e.id === valdId) || FARDIGA[0];
  const villkor = vald.villkor || [];
  const antal = (v) => (data ? sok(data.rader, v).length : null);
  const traffar = useMemo(() => (data ? sok(data.rader, villkor) : []), [data, villkor]);

  async function vaxlaOmgang() {
    if (!tabell) return setStatus('Kör supabase/spaningar.sql i Supabase för att kunna spara.');
    const pa = !markt(vald.id);
    const f = FARDIGA.find((x) => x.id === vald.id);
    const { error } = await sparaSpaning({ id: vald.id, namn: vald.namn, villkor: f ? null : vald.villkor, pa_omgang: pa });
    setStatus(error ? error.message : pa ? 'Märks på Omgång' : 'Märks inte längre på Omgång');
    laddaMina();
  }
  async function spara() {
    if (!tabell) return setStatus('Kör supabase/spaningar.sql i Supabase för att kunna spara.');
    if (!utkast.villkor.length) return setStatus('Lägg till minst ett villkor.');
    const { error } = await sparaSpaning({ id: utkast.id, namn: utkast.namn || 'Min spaning', villkor: utkast.villkor, pa_omgang: markt(utkast.id) });
    if (error) return setStatus(error.message);
    setValdId(utkast.id); setUtkast(null); setStatus('Sparat'); laddaMina();
  }
  async function radera() {
    await taBortSpaning(utkast.id); setUtkast(null); setValdId('f:raka'); laddaMina();
  }
  const ny = () => { setUtkast({ id: 'e:' + Date.now(), namn: 'Min spaning', villkor: [{ f: 'segrarIRad', op: '>=', v: 2 }] }); setMeny(true); setStatus(''); };
  const kopiera = () => { setUtkast({ id: 'e:' + Date.now(), namn: vald.namn + ' (kopia)', villkor: (vald.villkor || []).map((c) => ({ ...c })) }); setStatus(''); };
  const redigera = (e) => { setUtkast({ ...e, villkor: e.villkor.map((c) => ({ ...c })) }); setStatus(''); };
  const lagg = (f) => { const d = FALT[f]; setUtkast((u) => ({ ...u, villkor: [...u.villkor, { f, op: d.op || '>=', v: d.standard ?? '' }] })); setMeny(false); };

  const Rad = ({ s }) => {
    const n = antal(s.villkor);
    const aktiv = !utkast && vald.id === s.id || utkast?.id === s.id;
    return (
      <div onClick={() => { setUtkast(null); setValdId(s.id); setStatus(''); }} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid #ebe8df',
        background: aktiv ? '#eef5f0' : '#fff', borderLeft: aktiv ? '4px solid #16352a' : '4px solid transparent' }}>
        <b style={{ flex: 1, fontSize: 14 }}>{s.namn}{markt(s.id) ? ' ⚡' : ''}</b>
        <span style={{ background: '#16352a', color: '#fff', fontSize: 12, fontWeight: 700, borderRadius: 10, padding: '2px 8px', minWidth: 18, textAlign: 'center' }}>{n ?? '…'}</span>
      </div>
    );
  };
  const rubrik = { padding: '10px 14px', fontSize: 12, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#5b6b63', background: '#faf9f6' };

  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <section className="card" style={{ flex: '0 1 300px', overflow: 'hidden' }}>
        <div style={rubrik}>Färdiga spaningar</div>
        {FARDIGA.map((s) => <Rad key={s.id} s={s} />)}
        <div style={rubrik}>Mina spaningar</div>
        {egna.map((s) => <Rad key={s.id} s={s} />)}
        {!egna.length && <div className="muted" style={{ padding: '10px 14px', fontSize: 13 }}>Inga egna än.</div>}
        <div style={{ padding: 12 }}><button className="btn alt" style={{ width: '100%', justifyContent: 'center' }} onClick={ny}>+ Ny spaning</button></div>
      </section>

      <section style={{ flex: '1 1 560px', minWidth: 0, display: 'grid', gap: 16 }}>
        <div className="card pad">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              {utkast
                ? <input value={utkast.namn} onChange={(e) => setUtkast({ ...utkast, namn: e.target.value })} style={{ fontSize: 20, fontWeight: 700, color: '#16352a' }} aria-label="Namn på spaningen" />
                : <h2 style={{ margin: 0, color: '#16352a', fontSize: 24 }}>{vald.namn}</h2>}
              {!utkast && <div className="muted" style={{ marginTop: 4 }}>{vald.text || villkor.map(villkorText).join(' och ')}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="btn alt" onClick={vaxlaOmgang} aria-pressed={markt(vald.id)} style={markt(vald.id) ? { background: '#eef5f0', borderColor: '#16352a' } : undefined}>{markt(vald.id) ? '⚡ Märks på Omgång' : 'Märk på Omgång'}</button>
              {utkast ? (
                <>
                  {egna.some((e) => e.id === utkast.id) && <button className="btn alt" onClick={radera}>Ta bort</button>}
                  <button className="btn alt" onClick={() => setUtkast(null)}>Avbryt</button>
                  <button className="btn" onClick={spara}>Spara</button>
                </>
              ) : egna.some((e) => e.id === vald.id)
                ? <button className="btn alt" onClick={() => redigera(vald)}>Ändra</button>
                : <button className="btn alt" onClick={kopiera}>Kopiera och ändra</button>}
            </div>
          </div>
          {utkast && (
            <div style={{ marginTop: 14, background: '#f4f2ec', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Hästar där</span>
                {utkast.villkor.map((c, i) => (
                  <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {i > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: '#5b6b63' }}>och</span>}
                    <Villkor c={c} onAndra={(nc) => setUtkast((u) => ({ ...u, villkor: u.villkor.map((x, j) => (j === i ? nc : x)) }))} onTaBort={() => setUtkast((u) => ({ ...u, villkor: u.villkor.filter((_, j) => j !== i) }))} />
                  </span>
                ))}
                <span style={{ position: 'relative' }}>
                  <button className="chip" onClick={() => setMeny(!meny)} style={{ minHeight: 36, borderStyle: 'dashed' }}>+ Villkor</button>
                  {meny && (
                    <div className="card" style={{ position: 'absolute', top: 44, left: 0, width: 'min(600px, 86vw)', zIndex: 5, boxShadow: '0 12px 30px rgba(0,0,0,.14)', padding: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 14 }}>
                      {GRUPPER.map((g) => (
                        <div key={g}>
                          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#5b6b63', marginBottom: 6 }}>{g}</div>
                          {Object.entries(FALT).filter(([, d]) => d.grupp === g).map(([k, d]) => (
                            <button key={k} onClick={() => lagg(k)} style={{ display: 'block', font: 'inherit', fontSize: 14, padding: '5px 0', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left', color: '#1c1f1d' }}>{d.namn}</button>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </span>
              </div>
            </div>
          )}
          {status && <div className="muted" style={{ marginTop: 10, fontSize: 13 }}>{status}</div>}
          {!tabell && <div className="muted" style={{ marginTop: 10, fontSize: 13 }}>För att spara egna spaningar och märka på Omgång: kör supabase/spaningar.sql i Supabase.</div>}
        </div>

        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="row" style={{ fontWeight: 600, background: '#faf9f6', fontSize: 13, padding: '12px 20px' }}>
            <span style={{ width: 150 }}>Häst</span><span style={{ width: 110 }}>Senaste</span><span style={{ flex: 1 }}>Nästa start och vad som ändras</span><span style={{ width: 60, textAlign: 'right' }}>Min rek</span>
          </div>
          {fel && <div className="row" style={{ color: '#8b1d1d' }}>{fel}</div>}
          {!data && !fel && <div className="row muted">Räknar på startlistorna…</div>}
          {data && !data.kommande && <div className="row muted">Inga kommande startlistor i travdatabasen än. De hämtas när du öppnar Omgång.</div>}
          {data && data.kommande > 0 && !traffar.length && <div className="row muted">Inga hästar matchar just nu.</div>}
          {traffar.slice(0, 100).map(({ s, hist, fk }) => (
            <div key={s.race_id + s.hast_kort} className="row" style={{ alignItems: 'center', padding: '12px 20px', flexWrap: 'wrap' }}>
              <Link href={'/hast/' + encodeURIComponent(s.hast)} style={{ width: 150, fontWeight: 700, textDecoration: 'none' }}>{s.hast}</Link>
              <span style={{ width: 110, display: 'flex', gap: 3 }}>{hist.slice(0, 4).map((h, i) => <Plac key={i} h={h} />)}</span>
              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                <div className="muted" style={{ fontSize: 13 }}>{dag(s.datum)} · {s.bana}{s.lopp_nr ? ` lopp ${s.lopp_nr}` : ''}{s.startnr ? ` · nr ${s.startnr}` : ''}{s.kusk ? ` · ${s.kusk}` : ''}</div>
                {fk.byten.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                    {fk.byten.map(([k, v]) => <span key={k} style={{ fontSize: 12.5, background: '#fde7d3', color: '#8a3b0a', borderRadius: 8, padding: '3px 9px' }}><b>⇄ {k}:</b> {v}</span>)}
                  </div>
                )}
              </div>
              <span style={{ width: 60, textAlign: 'right' }}>{fk.minRek ? <span className={'tag ' + (fk.minRek === 'A' ? 'tag-stark' : fk.minRek === 'C' ? 'tag-varning' : 'tag-neutral')}>{fk.minRek}</span> : <span className="muted" style={{ fontSize: 13 }}>–</span>}</span>
            </div>
          ))}
          {traffar.length > 100 && <div className="row muted">Visar 100 av {traffar.length}. Lägg till ett villkor för att smalna av.</div>}
        </div>
      </section>
    </div>
  );
}
