'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { ratingClass, bokstav, fmtDate } from '@/lib/rek';

export default function Sok() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  useEffect(() => { const q0 = new URLSearchParams(window.location.search).get('q'); if (q0) setQ(q0); }, []);
  useEffect(() => {
    const url = q.trim() ? `/sok?q=${encodeURIComponent(q.trim())}` : '/sok';
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, '', url);
  }, [q]);

  useEffect(() => {
    const t = setTimeout(async () => {
      let query = supabase.from('reks').select('id, horse, rating, comment, race_date, track, forfattare').order('race_date', { ascending: false, nullsFirst: false }).limit(60);
      const s = q.trim().replace(/[%,()]/g, ' ');
      if (s) query = query.or(`horse.ilike.%${s}%,comment.ilike.%${s}%`);
      const { data } = await query;
      setRows(data || []);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <main>
      <div className="eyebrow">Sök</div>
      <h1>Alla rekar</h1>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Häst eller ord i kommentaren, t.ex. galopp" style={{ margin: '20px 0', fontSize: 18 }} autoFocus />
      <section className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 && <div className="row muted">Inga träffar.</div>}
        {rows.map((r) => (
          <div key={r.id} className="row">
            <div style={{ width: 200, flex: 'none' }}>
              <Link href={'/hast/' + encodeURIComponent(r.horse)} style={{ fontWeight: 600, textDecoration: 'none' }}>{r.horse}</Link>
              <div className="muted" style={{ fontSize: 13 }}>{fmtDate(r.race_date)}{r.track ? ' · ' + r.track : ''}</div>
            </div>
            <div style={{ flex: '1 1 360px', minWidth: 0 }}>
              {r.forfattare && <span className="fran" style={{ marginRight: 6 }}>Från {r.forfattare}</span>}
              {r.rating && <span className={ratingClass(r.rating)}>{bokstav(r.rating)}</span>}
              <div style={{ marginTop: 4 }}>{r.comment}</div>
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
