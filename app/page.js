'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { parseStartList, ratingClass, fmtDate } from '@/lib/rek';

const EXEMPEL = `V75-1
1 Kvällsbris Ås   K. Lindqvist
2 Tindra Bok   J. Holm
3 Silverfrost   A. Berg`;

export default function Omgang() {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(true);
  const [reks, setReks] = useState({});
  const [sel, setSel] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('startlista');
    if (saved) { setText(saved); setEditing(false); }
  }, []);

  const races = useMemo(() => parseStartList(text), [text]);
  const keys = useMemo(() => [...new Set(races.flatMap((r) => r.horses.map((h) => h.key)))], [races]);

  useEffect(() => {
    if (editing || keys.length === 0) return;
    setLoading(true);
    supabase.from('reks').select('*').in('horse_key', keys)
      .order('race_date', { ascending: false, nullsFirst: false })
      .then(({ data }) => {
        const by = {};
        for (const r of data || []) (by[r.horse_key] ||= []).push(r);
        setReks(by);
        setLoading(false);
      });
  }, [keys, editing]);

  function visa() {
    localStorage.setItem('startlista', text);
    setSel(0);
    setEditing(false);
  }

  const withRek = keys.filter((k) => reks[k]?.length).length;
  const race = races[sel];

  return (
    <main>
      <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">Inför omgången</div>
          <h1>Dina rekar i loppen</h1>
        </div>
        <div className="flex">
          {!editing && <span className="card" style={{ padding: '10px 16px', fontSize: 14 }}><b>{withRek}</b> av {keys.length} hästar har rekar</span>}
          {!editing && <button className="btn alt" onClick={() => setEditing(true)}>Ny startlista</button>}
          <Link href="/ny" className="btn orange">+ Ny rek</Link>
        </div>
      </div>

      {editing ? (
        <section className="card pad" style={{ marginTop: 24 }}>
          <label>Klistra in startlistan
            <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXEMPEL} />
          </label>
          <p className="muted">En rad per häst som börjar med startnumret. Rader som ”V75-1”, ”Lopp 3” eller ”Avd 2” startar ett nytt lopp.</p>
          <button className="btn" onClick={visa} disabled={!keys.length}>Visa mina rekar ({keys.length} hästar)</button>
        </section>
      ) : (
        <>
          <div className="flex" style={{ margin: '24px 0 16px' }}>
            {races.map((r, i) => {
              const n = r.horses.filter((h) => reks[h.key]?.length).length;
              return (
                <button key={i} className={'chip' + (i === sel ? ' on' : '')} onClick={() => setSel(i)}>
                  {r.title}{n ? ` · ${n} med rekar` : ''}
                </button>
              );
            })}
          </div>
          {race && (
            <section className="card" style={{ overflow: 'hidden' }}>
              {loading && <div className="row muted">Hämtar rekar…</div>}
              {race.horses.map((h) => {
                const list = reks[h.key] || [];
                const last = list[0];
                return (
                  <div key={h.nr + h.key} className={'row' + (last ? '' : ' none')}>
                    <div className="nr">{h.nr}</div>
                    <div style={{ width: 210, flex: 'none' }}>
                      <Link href={'/hast/' + encodeURIComponent(h.name)} style={{ fontWeight: 600, fontSize: 16, textDecoration: 'none' }}>{h.name}</Link>
                      {h.info && <div className="muted" style={{ fontSize: 13 }}>{h.info}</div>}
                    </div>
                    <div style={{ flex: '1 1 380px', minWidth: 0 }}>
                      {last ? (
                        <>
                          <div className="flex" style={{ marginBottom: 6 }}>
                            {last.rating && <span className={ratingClass(last.rating)}>{last.rating}</span>}
                            <span className="muted" style={{ fontSize: 13 }}>
                              {list.length} {list.length === 1 ? 'rek' : 'rekar'} · senast {fmtDate(last.race_date)}{last.track ? ' · ' + last.track : ''}
                            </span>
                          </div>
                          <div style={{ lineHeight: 1.45 }}>”{last.comment}”</div>
                          {list.length > 1 && <Link href={'/hast/' + encodeURIComponent(h.name)} style={{ fontSize: 14 }}>Visa alla {list.length} rekar →</Link>}
                        </>
                      ) : (
                        <div className="muted">Inga rekar om hästen ännu</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
    </main>
  );
}
