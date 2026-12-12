'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { rekarFor } from '@/lib/namn';
import HastInfo from '@/components/HastInfo';
import { horseKey, ratingClass, fmtDate, fmtOdds, fmtProcent } from '@/lib/rek';

const TOPP3 = /^(1|2|3)(:a|:e)?$/;

export default function Hast({ params }) {
  const { namn } = use(params);
  const name = decodeURIComponent(namn);
  const [reks, setReks] = useState(null);
  const [redigerar, setRedigerar] = useState(null); // { id, comment, rating, rank }
  const [sparar, setSparar] = useState(false);
  const [fakta, setFakta] = useState(null);

  async function load() {
    const k = horseKey(name);
    const by = await rekarFor([k]);
    setReks(by[k] || []);
    const { data } = await supabase.from('hastinfo').select('data, uppdaterad').eq('horse_kort', k).maybeSingle();
    setFakta(data);
  }
  useEffect(() => { load(); }, [name]);

  async function setResult(id, result) {
    await supabase.from('reks').update({ result }).eq('id', id);
    setReks((r) => r.map((x) => (x.id === id ? { ...x, result } : x)));
  }
  async function sparaRedigering() {
    const { id, comment, rating, rank } = redigerar;
    setSparar(true);
    const u = { comment, rating: rating || null, rank: rank ? Number(rank) : null };
    const { error } = await supabase.from('reks').update(u).eq('id', id);
    setSparar(false);
    if (error) { window.alert('Kunde inte spara: ' + error.message); return; }
    setReks((r) => r.map((x) => (x.id === id ? { ...x, ...u } : x)));
    setRedigerar(null);
  }

  // Rekar från Ny rek-dokumentet ändras i dokumentet, annars skrivs ändringen över nästa gång det sparas
  const dokumentLank = (r) => {
    if (!r.source?.startsWith('app:')) return null;
    const game = r.source.slice(4);
    return `/ny?game=${encodeURIComponent(game)}&date=${r.race_date || ''}`;
  };

  async function remove(id) {
    if (!window.confirm('Ta bort reken? Den hamnar i papperskorgen i databasen.')) return;
    await supabase.from('reks').delete().eq('id', id);
    setReks((r) => r.filter((x) => x.id !== id));
  }

  if (!reks) return <main className="muted">Laddar…</main>;

  const strong = reks.filter((r) => !r.forfattare && r.rating === 'Stark' && r.result);
  const strongHit = strong.filter((r) => TOPP3.test(r.result.trim())).length;
  const tagCount = {};
  reks.forEach((r) => (r.tags || []).forEach((t) => (tagCount[t] = (tagCount[t] || 0) + 1)));
  const topTags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const display = reks[0]?.horse || name;
  const first = reks.length ? reks[reks.length - 1].race_date : null;

  return (
    <main>
      <Link href="/" style={{ fontSize: 14 }}>← Till omgången</Link>
      <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-end', margin: '12px 0 20px', gap: 20 }}>
        <h1>{display}</h1>
        <div className="flex" style={{ gap: 12 }}>
          <div className="card" style={{ padding: '10px 16px' }}>
            <div style={{ fontSize: 24, fontWeight: 700, color: '#16352a' }}>{reks.length}</div>
            <div className="muted" style={{ fontSize: 13 }}>{reks.length === 1 ? 'rek' : 'rekar'}{first ? ' sedan ' + first.slice(0, 4) : ''}</div>
          </div>
          {strong.length > 0 && (
            <div className="card" style={{ padding: '10px 16px' }}>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#14532d' }}>{strongHit} av {strong.length}</div>
              <div className="muted" style={{ fontSize: 13 }}>”Stark” blev topp 3</div>
            </div>
          )}
          <Link href="/ny" className="btn orange">+ Ny rek</Link>
        </div>
      </div>

      {fakta?.data && (
        <section className="card pad" style={{ marginBottom: 20 }}>
          <div className="flex" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <b>Fakta om hästen</b>
            <span className="muted" style={{ fontSize: 12 }}>Från ATG, uppdaterad {new Date(fakta.uppdaterad).toLocaleDateString('sv-SE')}</span>
          </div>
          <HastInfo info={fakta.data} />
        </section>
      )}

      {topTags.length > 0 && (
        <div className="flex" style={{ marginBottom: 20 }}>
          <span className="muted">Återkommande:</span>
          {topTags.map(([t, n]) => <span key={t} className="chip on" style={{ minHeight: 0, padding: '6px 12px', fontSize: 13, borderRadius: 8 }}>{t} ×{n}</span>)}
        </div>
      )}

      {reks.length === 0 && <div className="card pad muted">Inga rekar om {name} ännu.</div>}
      <div style={{ display: 'grid', gap: 12 }}>
        {reks.map((r) => (
          <article key={r.id} className={'card' + (r.forfattare ? ' annan' : '')} style={{ padding: '16px 20px', display: 'flex', flexWrap: 'wrap', gap: 18 }}>
            <div style={{ width: 150, flex: 'none' }}>
              <div style={{ fontWeight: 700, color: '#16352a' }}>{fmtDate(r.race_date)}</div>
              <div className="muted" style={{ fontSize: 13 }}>{[r.track, r.race].filter(Boolean).join(' · ')}</div>
              {(r.spar || r.distans || r.odds) && (
                <div style={{ fontSize: 13, marginTop: 4, fontWeight: 600, color: '#3d4a44' }}>
                  {[r.spar && `Spår ${r.spar}`, r.startmetod, r.distans && `${r.distans} m`].filter(Boolean).join(' · ')}
                  {(r.odds || r.spelprocent != null) && (
                    <div style={{ color: '#8a3b0a' }}>{[r.odds && `Odds ${fmtOdds(r.odds)}`, r.spelprocent != null && `Spelad ${fmtProcent(r.spelprocent)}`].filter(Boolean).join(' · ')}</div>
                  )}
                </div>
              )}
            </div>
            <div style={{ flex: '1 1 380px', minWidth: 0 }}>
              <div className="flex">
                {r.forfattare && <span className="fran">Från {r.forfattare}</span>}
                {r.rating && <span className={ratingClass(r.rating)}>{r.rating}</span>}
                {r.rank && <span className="tag" style={{ background: '#16352a', color: '#fff' }}>Rank {r.rank}</span>}
                {(r.tags || []).map((t) => <span key={t} className="muted" style={{ fontSize: 13 }}>#{t}</span>)}
              </div>
              {redigerar?.id === r.id ? (
                <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                  <textarea rows={Math.max(3, (redigerar.comment || '').split('\n').length + 1)} value={redigerar.comment}
                    onChange={(e) => setRedigerar({ ...redigerar, comment: e.target.value })} style={{ fontSize: 15, lineHeight: 1.5 }} autoFocus />
                  <div className="flex">
                    <select value={redigerar.rating || ''} onChange={(e) => setRedigerar({ ...redigerar, rating: e.target.value })} style={{ width: 150, padding: 8 }} aria-label="Bedömning">
                      <option value="">Ingen bedömning</option>
                      {['Stark', 'Intressant', 'Neutral', 'Varning'].map((b) => <option key={b} value={b}>{b}</option>)}
                    </select>
                    <select value={redigerar.rank || ''} onChange={(e) => setRedigerar({ ...redigerar, rank: e.target.value })} style={{ width: 120, padding: 8 }} aria-label="Rank">
                      <option value="">Ingen rank</option>
                      {Array.from({ length: 15 }, (_, i) => <option key={i + 1} value={i + 1}>Rank {i + 1}</option>)}
                    </select>
                    <button className="btn" style={{ minHeight: 40 }} onClick={sparaRedigering} disabled={sparar}>{sparar ? 'Sparar…' : 'Spara'}</button>
                    <button className="btn alt" style={{ minHeight: 40 }} onClick={() => setRedigerar(null)}>Avbryt</button>
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ margin: '8px 0 0', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{r.comment}</p>
                  {r.annanStavning && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Stavat ”{r.horse}” i reken</div>}
                </>
              )}
            </div>
            <div style={{ width: 130, flex: 'none' }}>
              <label style={{ fontSize: 12 }}>Resultat
                <input defaultValue={r.result || ''} placeholder="t.ex. 1, 4, galopp" onBlur={(e) => e.target.value !== (r.result || '') && setResult(r.id, e.target.value)} style={{ padding: 8, fontSize: 15 }} />
              </label>
              <div className="flex" style={{ gap: 10 }}>
                {dokumentLank(r) ? (
                  <Link href={dokumentLank(r)} style={{ fontSize: 13, padding: '8px 0' }} title="Reken kommer från Ny rek-dokumentet">Ändra i dokumentet</Link>
                ) : (
                  <button onClick={() => setRedigerar({ id: r.id, comment: r.comment || '', rating: r.rating || '', rank: r.rank || '' })} style={{ background: 'none', border: 0, color: '#16352a', fontSize: 13, cursor: 'pointer', padding: '8px 0', textDecoration: 'underline' }}>Ändra</button>
                )}
                <button onClick={() => remove(r.id)} style={{ background: 'none', border: 0, color: '#8b1d1d', fontSize: 13, cursor: 'pointer', padding: '8px 0' }}>Ta bort</button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
