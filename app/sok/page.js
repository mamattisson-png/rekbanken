'use client';
import { useSvep } from '@/lib/useSvep';
import Tillbaka from '@/components/Tillbaka';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { ratingClass, bokstav, fmtDate } from '@/lib/rek';
import SokTravdata from '@/components/SokTravdata';

export default function Sok() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [flik, setFlik] = useState('rekar');
  useSvep('dokument', { vanster: () => setFlik('databas'), hoger: () => setFlik('rekar') });
  const [antalRekar, setAntalRekar] = useState(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('q')) setQ(p.get('q'));
    if (p.get('flik') === 'databas') setFlik('databas');
    supabase.from('reks').select('id', { count: 'exact', head: true }).then(({ count }) => setAntalRekar(count));
  }, []);
  useEffect(() => {
    const url = flik === 'databas' ? '/sok?flik=databas' : q.trim() ? `/sok?q=${encodeURIComponent(q.trim())}` : '/sok';
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, '', url);
  }, [q, flik]);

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
    <main><Tillbaka />
      <div className="eyebrow">Sök</div>
      <h1>Rekar, hästar och folk</h1>
      <div className="sokflikar">
        <button className={'flik' + (flik === 'rekar' ? ' on' : '')} onClick={() => setFlik('rekar')}>Mina rekar{antalRekar != null && <span>{antalRekar.toLocaleString('sv-SE')}</span>}</button>
        <button className={'flik' + (flik === 'databas' ? ' on' : '')} onClick={() => setFlik('databas')}>Travdatabasen</button>
      </div>
      {flik === 'databas' ? <SokTravdata /> : <>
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
      </>}
    </main>
  );
}
