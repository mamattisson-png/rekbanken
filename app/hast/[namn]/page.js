'use client';
import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { horseKey, ratingClass, fmtDate, fmtOdds, fmtProcent } from '@/lib/rek';

const TOPP3 = /^(1|2|3)(:a|:e)?$/;

export default function Hast({ params }) {
  const { namn } = use(params);
  const name = decodeURIComponent(namn);
  const [reks, setReks] = useState(null);

  async function load() {
    const { data } = await supabase.from('reks').select('*').eq('horse_key', horseKey(name))
      .order('race_date', { ascending: false, nullsFirst: false });
    setReks(data || []);
  }
  useEffect(() => { load(); }, [name]);

  async function setResult(id, result) {
    await supabase.from('reks').update({ result }).eq('id', id);
    setReks((r) => r.map((x) => (x.id === id ? { ...x, result } : x)));
  }
  async function remove(id) {
    if (!window.confirm('Ta bort reken? Det går inte att ångra.')) return;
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
              <p style={{ margin: '8px 0 0', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{r.comment}</p>
            </div>
            <div style={{ width: 130, flex: 'none' }}>
              <label style={{ fontSize: 12 }}>Resultat
                <input defaultValue={r.result || ''} placeholder="t.ex. 1, 4, galopp" onBlur={(e) => e.target.value !== (r.result || '') && setResult(r.id, e.target.value)} style={{ padding: 8, fontSize: 15 }} />
              </label>
              <button onClick={() => remove(r.id)} style={{ background: 'none', border: 0, color: '#8b1d1d', fontSize: 13, cursor: 'pointer', padding: '8px 0' }}>Ta bort</button>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
