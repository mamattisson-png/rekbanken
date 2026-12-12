'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { horseKey, RATINGS, TAGS, ratingClass, fmtDate } from '@/lib/rek';

const today = () => new Date().toISOString().slice(0, 10);

export default function NyRek() {
  const [meta, setMeta] = useState({ race_date: today(), track: '', race: '' });
  const [horse, setHorse] = useState('');
  const [rating, setRating] = useState('Intressant');
  const [tags, setTags] = useState([]);
  const [comment, setComment] = useState('');
  const [known, setKnown] = useState(null);
  const [saved, setSaved] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const m = localStorage.getItem('nyrek-meta');
    if (m) setMeta(JSON.parse(m));
  }, []);
  useEffect(() => { localStorage.setItem('nyrek-meta', JSON.stringify(meta)); }, [meta]);

  // Visa om hästen redan finns
  useEffect(() => {
    const key = horseKey(horse);
    if (key.length < 3) { setKnown(null); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('reks').select('rating, race_date')
        .eq('horse_key', key).order('race_date', { ascending: false, nullsFirst: false });
      setKnown(data || []);
    }, 300);
    return () => clearTimeout(t);
  }, [horse]);

  const toggle = (t) => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));

  async function save(next) {
    if (!horse.trim()) return;
    setBusy(true); setMsg(null);
    const row = { ...meta, race_date: meta.race_date || null, horse: horse.trim(), rating, tags, comment: comment.trim() };
    const { error } = await supabase.from('reks').insert(row);
    setBusy(false);
    if (error) { setMsg({ err: true, text: 'Kunde inte spara: ' + error.message }); return; }
    setSaved((s) => [{ horse: row.horse, rating, comment: row.comment }, ...s]);
    setMsg({ text: `Sparat: ${row.horse}` });
    if (next) { setHorse(''); setComment(''); setTags([]); setRating('Intressant'); }
  }

  const set = (k) => (e) => setMeta({ ...meta, [k]: e.target.value });

  return (
    <main style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'flex-start' }}>
      <section className="card pad" style={{ flex: '999 1 520px', minWidth: 0 }}>
        <h1 style={{ fontSize: 30 }}>Skriv in en rek</h1>
        <p className="muted">Datum, bana och lopp ligger kvar till nästa häst.</p>
        <div className="grid3">
          <label>Datum<input type="date" value={meta.race_date} onChange={set('race_date')} /></label>
          <label>Bana<input value={meta.track} onChange={set('track')} placeholder="Solvalla" /></label>
          <label>Lopp<input value={meta.race} onChange={set('race')} placeholder="V75-4" /></label>
        </div>
        <label style={{ marginTop: 18 }}>Häst
          <input value={horse} onChange={(e) => setHorse(e.target.value)} style={{ fontSize: 18, border: '2px solid #16352a' }} autoFocus />
        </label>
        {known && known.length > 0 && (
          <div className="hint" style={{ marginTop: 8 }}>
            Känd häst · {known.length} tidigare {known.length === 1 ? 'rek' : 'rekar'} · senast ”{known[0].rating || '–'}” {fmtDate(known[0].race_date)}.{' '}
            <Link href={'/hast/' + encodeURIComponent(horse)}>Visa hästkort</Link>
          </div>
        )}
        {known && known.length === 0 && <div className="muted" style={{ marginTop: 8 }}>Ny häst, inga tidigare rekar.</div>}

        <div style={{ marginTop: 18, fontSize: 13, fontWeight: 600 }}>Bedömning</div>
        <div className="flex" style={{ marginTop: 8 }}>
          {RATINGS.map((r) => (
            <button key={r} type="button" className={'chip' + (r === rating ? ' on' : '')} onClick={() => setRating(r)}>{r}</button>
          ))}
        </div>
        <div style={{ marginTop: 18, fontSize: 13, fontWeight: 600 }}>Snabbtaggar</div>
        <div className="flex" style={{ marginTop: 8 }}>
          {TAGS.map((t) => (
            <button key={t} type="button" className={'chip' + (tags.includes(t) ? ' on' : '')} onClick={() => toggle(t)}>{tags.includes(t) ? '✓ ' : ''}{t}</button>
          ))}
        </div>
        <label style={{ marginTop: 18 }}>Kommentar
          <textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
        {msg && <div className={'msg' + (msg.err ? ' err' : '')} style={{ marginTop: 14 }}>{msg.text}</div>}
        <div className="flex" style={{ marginTop: 20, gap: 12 }}>
          <button className="btn" onClick={() => save(true)} disabled={busy || !horse.trim()}>Spara och nästa häst</button>
          <button className="btn alt" onClick={() => save(false)} disabled={busy || !horse.trim()}>Spara</button>
        </div>
      </section>
      <aside style={{ flex: '1 1 280px', minWidth: 0 }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>Sparat nu</div>
        {saved.length === 0 && <div className="muted">Inget sparat än.</div>}
        <div style={{ display: 'grid', gap: 10 }}>
          {saved.map((s, i) => (
            <div key={i} className="card" style={{ padding: '12px 16px' }}>
              <div style={{ fontWeight: 600 }}>{s.horse} <span className={ratingClass(s.rating)} style={{ marginLeft: 6 }}>{s.rating}</span></div>
              {s.comment && <div className="muted" style={{ marginTop: 4 }}>{s.comment}</div>}
            </div>
          ))}
        </div>
      </aside>
    </main>
  );
}
