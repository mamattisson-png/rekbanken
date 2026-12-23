'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Nedrakning from '@/components/Nedrakning';
import Vader from '@/components/Vader';
import { sparaOdds } from '@/lib/oddshistorik';
import { supabase } from '@/lib/supabase';
import { tillState, rankOrdning } from '@/lib/anteckning';
import { fmtProcent } from '@/lib/rek';

// Lördagsläge: bara din rankning och procent, en avdelning i taget. Byggt för mobilen på banan.
const GF = { A: '#3f7a5e', B: '#c98a4b', C: '#a14a4a' };
const idag = () => new Date().toLocaleDateString('sv-SE');
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');
const dagNamn = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'long' });

export default function Lordag() {
  const [date, setDate] = useState(null);
  const [spelLista, setSpelLista] = useState(null);
  const [spelId, setSpelId] = useState(null);
  const [spel, setSpel] = useState(null);
  const [ant, setAnt] = useState(undefined);
  const [aktiv, setAktiv] = useState(0);
  const [fel, setFel] = useState('');
  const rail = useRef(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setDate(q.get('date') || idag());
    if (q.get('game')) setSpelId(q.get('game'));
  }, []);

  useEffect(() => {
    if (!date) return;
    fetch('/api/atg/omgang?date=' + date).then((r) => r.json()).then((d) => {
      if (d.error) return setFel(d.error);
      setSpelLista(d.spel || []);
      setSpelId((id) => id || d.spel?.[0]?.id || null);
    }).catch((e) => setFel(String(e)));
  }, [date]);

  useEffect(() => {
    if (!spelId) return;
    setSpel(null); setAnt(undefined); setAktiv(0);
    fetch('/api/atg/omgang?game=' + encodeURIComponent(spelId)).then((r) => r.json()).then((d) => { if (d.error) return setFel(d.error); setSpel(d); sparaOdds(d).catch(() => {}); });
    supabase.from('anteckningar').select('text, meta').eq('game_id', spelId).maybeSingle().then(({ data }) => setAnt(data || null));
    try { history.replaceState(null, '', `/lordag?date=${date}&game=${encodeURIComponent(spelId)}`); } catch {}
  }, [spelId, date]);

  const avdelningar = useMemo(() => {
    if (!spel || ant === undefined) return [];
    const st = tillState(ant?.text || '', spel);
    const rank = ant?.meta?.rank || {}, procent = ant?.meta?.procent || {};
    return spel.lopp.map((l) => {
      const ordning = rankOrdning(l, st, rank).filter((o) => !o.h.struken);
      const med = new Set(ordning.map((o) => o.h.nr));
      return {
        l,
        rader: ordning.map((o) => ({ ...o, p: procent[l.avd + ':' + o.h.nr] || null })),
        ovriga: l.hastar.filter((h) => !med.has(h.nr) && !h.struken).map((h) => h.nr),
        strukna: l.hastar.filter((h) => h.struken).map((h) => h.nr)
      };
    });
  }, [spel, ant]);

  const vald = spelLista?.find((s) => s.id === spelId);
  const spelstopp = vald?.start || spel?.lopp?.[0]?.start;
  const gaTill = (i) => { const el = rail.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };
  const onScroll = () => { const el = rail.current; if (el) setAktiv(Math.round(el.scrollLeft / el.clientWidth)); };

  return (
    <div style={{ minHeight: '100dvh', background: '#10291f', color: '#f4f2ec', display: 'flex', flexDirection: 'column', fontFamily: 'inherit' }}>
      <div style={{ padding: '14px 16px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <Link href={spelId ? `/?date=${date}&game=${encodeURIComponent(spelId)}` : '/'} aria-label="Tillbaka till Omgång"
          style={{ color: '#f4f2ec', textDecoration: 'none', width: 40, height: 40, display: 'grid', placeItems: 'center', borderRadius: 12, background: 'rgba(255,255,255,.08)' }}><svg viewBox="0 0 24 24" aria-hidden="true" style={{ width: 22, height: 22, fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M15 5l-7 7 7 7" /></svg></Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, letterSpacing: '.1em', textTransform: 'uppercase', color: '#a9c2b6', fontWeight: 700 }}>
            {date ? dagNamn(date) : ''}{vald ? ` · ${vald.typ}` : ''}{spelstopp ? ` · Spelstopp ${klock(spelstopp)}` : ''}
          </div>
          <div style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{vald?.bana || 'Lördagsläge'}</div>
        </div>
        <Nedrakning start={spelstopp} mork style={{ padding: '6px 10px', fontSize: 13 }} />
      </div>

      {spelLista && spelLista.length > 1 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: '0 16px 10px' }}>
          {spelLista.map((s) => (
            <button key={s.id} onClick={() => setSpelId(s.id)}
              style={{ flex: 'none', font: 'inherit', fontSize: 13, fontWeight: 600, borderRadius: 16, padding: '6px 12px', border: '1px solid rgba(255,255,255,.25)', background: s.id === spelId ? '#f4f2ec' : 'transparent', color: s.id === spelId ? '#10291f' : '#f4f2ec' }}>
              {s.typ} {s.bana}
            </button>
          ))}
        </div>
      )}

      {fel && <div style={{ margin: 16, padding: 12, borderRadius: 10, background: '#5a1f1f' }}>{fel}</div>}
      {!fel && (!spel || ant === undefined) && <div style={{ padding: 24, color: '#a9c2b6' }}>Hämtar…</div>}
      {spelLista && spelLista.length === 0 && <div style={{ padding: 24, color: '#a9c2b6' }}>Inga spel den här dagen.</div>}

      {avdelningar.length > 0 && (
        <>
          <div ref={rail} onScroll={onScroll} style={{ flex: 1, display: 'flex', overflowX: 'auto', scrollSnapType: 'x mandatory', scrollbarWidth: 'none' }}>
            {avdelningar.map(({ l, rader, ovriga, strukna }) => (
              <section key={l.avd} style={{ flex: '0 0 100%', scrollSnapAlign: 'start', padding: '4px 16px 16px', boxSizing: 'border-box' }}>
                <div style={{ background: '#173a2c', borderRadius: 18, padding: '16px 14px', minHeight: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
                    <span style={{ fontSize: 30, fontWeight: 800 }}>{l.titel}</span>
                    <span style={{ color: '#a9c2b6', fontSize: 14 }}>{[l.distans && `${l.distans} m`, l.startmetod, klock(l.start)].filter(Boolean).join(' · ')}</span>
                  </div>
                  {l.bana && l.start && <div style={{ margin: '-4px 0 12px' }}><Vader bana={l.bana} start={l.start} mork style={{ whiteSpace: 'normal' }} /></div>}
                  {!rader.length && <div style={{ color: '#a9c2b6', padding: '20px 0' }}>Ingen rankning i den här avdelningen. Ranka i Ny rek.</div>}
                  {rader.map((o, i) => (
                    <div key={o.h.nr} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 10px', marginBottom: 6, borderRadius: 12, background: i === 0 ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.04)' }}>
                      <span style={{ width: 34, height: 34, borderRadius: 9, background: GF[o.g], display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 16, flex: 'none' }}>{i + 1}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontWeight: 700, fontSize: 18, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          <span style={{ color: '#a9c2b6', marginRight: 6 }}>{o.h.nr}</span>{o.h.name}
                        </span>
                        {o.h.spelprocent != null && <span style={{ fontSize: 12, color: '#a9c2b6' }}>Spelad {fmtProcent(o.h.spelprocent)}</span>}
                      </span>
                      {o.p != null && <span style={{ fontSize: 22, fontWeight: 800, color: '#f1b37a', flex: 'none' }}>{o.p} %</span>}
                    </div>
                  ))}
                  {(ovriga.length > 0 || strukna.length > 0) && (
                    <div style={{ marginTop: 12, fontSize: 13, color: '#a9c2b6' }}>
                      {ovriga.length > 0 && <>Ej rankade: {ovriga.join(', ')}</>}
                      {strukna.length > 0 && <div>Strukna: {strukna.join(', ')}</div>}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, padding: '6px 0 18px' }}>
            {avdelningar.map((a, i) => (
              <button key={a.l.avd} onClick={() => gaTill(i)} aria-label={'Avdelning ' + a.l.avd}
                style={{ minWidth: 34, height: 34, borderRadius: 17, border: 0, font: 'inherit', fontWeight: 700, fontSize: 14, background: i === aktiv ? '#e8833a' : 'rgba(255,255,255,.1)', color: '#fff' }}>{a.l.avd}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
