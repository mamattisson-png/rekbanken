'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { tillState, rankOrdning } from '@/lib/anteckning';
import { fmtProcent } from '@/lib/rek';

// Gräns för tipset: din procent minst så här många procentenheter över spelprocenten
export const TIPS_GRANS = 4;

const GF = { A: '#2f5a46', B: '#c98a4b', C: '#8b3a3a' };
const Grupp = ({ g }) => <span style={{ background: GF[g], color: '#fff', borderRadius: 5, padding: '1px 6px', fontSize: 11, fontWeight: 800 }}>{g}</span>;
const plats = (r) => /^\d+$/.test(r || '') ? Number(r) : null;
const platsText = (r) => (plats(r) ? plats(r) + (plats(r) <= 2 ? ':a' : ':e') : r || '–');

// Två rutor överst på Omgång:
// 1) Tips när du tror mer än spelarna (lopp som inte är körda)
// 2) Sammanfattning efter loppen (avdelningar med resultat)
export default function OmgangInsikter({ spel, date, onValjAvd, utanTips = false }) {
  const [ant, setAnt] = useState(undefined);
  const [visaAlla, setVisaAlla] = useState(false);
  const [oppen, setOppen] = useState(null); // 'tips' | 'gick'

  useEffect(() => {
    setAnt(undefined);
    if (!spel?.id) return;
    supabase.from('anteckningar').select('text, meta').eq('game_id', spel.id).maybeSingle()
      .then(({ data }) => setAnt(data || null));
  }, [spel?.id]);

  const { tips, sammanfattning } = useMemo(() => {
    if (!spel || !ant) return { tips: [], sammanfattning: [] };
    const st = tillState(ant.text || '', spel);
    const rank = ant.meta?.rank || {};
    const procent = ant.meta?.procent || {};
    const tips = [], sammanfattning = [];
    for (const l of spel.lopp) {
      const kort = l.hastar.some((h) => h.resultat && !h.struken);
      const ordning = rankOrdning(l, st, rank);
      const gruppFor = (nr) => ordning.find((o) => o.h.nr === nr)?.g || null;
      if (!kort) {
        for (const h of l.hastar) {
          const p = procent[l.avd + ':' + h.nr];
          if (h.struken || !p || h.spelprocent == null) continue;
          const v = Math.round(p - h.spelprocent);
          if (v >= TIPS_GRANS) tips.push({ l, h, p, v, g: gruppFor(h.nr) });
        }
        continue;
      }
      if (!ordning.length) continue; // ingen rankning i den avdelningen
      const vinnare = l.hastar.find((h) => plats(h.resultat) === 1);
      const vinnarRank = vinnare ? ordning.findIndex((o) => o.h.nr === vinnare.nr) : -1;
      const a = ordning.filter((o) => o.g === 'A');
      const aTopp3 = a.filter((o) => { const pl = plats(o.h.resultat); return pl && pl <= 3; });
      const etta = ordning[0];
      sammanfattning.push({ l, vinnare, vinnarRank, vinnarGrupp: vinnare ? gruppFor(vinnare.nr) : null, a, aTopp3, etta });
    }
    tips.sort((x, y) => y.v - x.v);
    return { tips, sammanfattning };
  }, [spel, ant]);

  if (!spel || ant === undefined) return null;
  if (!tips.length && !sammanfattning.length) return null;

  const missade = sammanfattning.filter((s) => s.vinnare && s.vinnarRank < 0);
  const traff = sammanfattning.filter((s) => s.vinnarRank === 0).length;
  const visadeTips = visaAlla ? tips : tips.slice(0, 5);
  const nyLank = `/ny?date=${date}&game=${encodeURIComponent(spel.id)}`;

  const vaxla = (k) => setOppen(oppen === k ? null : k);
  return (
    <>
      {!utanTips && tips.length > 0 && (
        <button className={'bricka' + (oppen === 'tips' ? ' on' : '')} onClick={() => vaxla('tips')} aria-expanded={oppen === 'tips'}>
          <span style={{ color: oppen === 'tips' ? '#a7e3bb' : '#1f7a45' }}>＋</span> {tips.length} {tips.length === 1 ? 'häst' : 'hästar'} du tror mer på <span className="pil">{oppen === 'tips' ? '▲' : '▼'}</span>
        </button>
      )}
      {sammanfattning.length > 0 && (
        <button className={'bricka' + (oppen === 'gick' ? ' on' : '')} onClick={() => vaxla('gick')} aria-expanded={oppen === 'gick'}>
          Så gick det · {sammanfattning.length} {sammanfattning.length === 1 ? 'körd' : 'körda'} · ettan vann {traff} <span className="pil">{oppen === 'gick' ? '▲' : '▼'}</span>
        </button>
      )}
      {oppen === 'tips' && tips.length > 0 && (
        <section className="card pad" style={{ flexBasis: '100%', order: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 17 }}>Du tror mer än spelarna</div>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>Din procent minst {TIPS_GRANS} procentenheter över spelprocenten</div>
          {visadeTips.map(({ l, h, p, v, g }) => (
            <button key={l.avd + ':' + h.nr} onClick={() => onValjAvd?.(l.avd - 1)}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', border: 0, borderTop: '1px solid #ebe8df', background: 'none', font: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
              <span className="muted" style={{ width: 54, fontSize: 13 }}>{l.titel}</span>
              {g && <Grupp g={g} />}
              <b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.nr} {h.name}</b>
              <span style={{ fontSize: 13, color: '#5b6b63', whiteSpace: 'nowrap' }}>{p} % mot {fmtProcent(h.spelprocent)}</span>
              <span style={{ fontSize: 12, fontWeight: 800, background: '#dcefe3', color: '#14532d', borderRadius: 6, padding: '3px 7px' }}>+{v}</span>
            </button>
          ))}
          {tips.length > 5 && (
            <button className="btn alt" style={{ marginTop: 8 }} onClick={() => setVisaAlla(!visaAlla)}>{visaAlla ? 'Visa färre' : `Visa alla ${tips.length}`}</button>
          )}
        </section>
      )}

      {oppen === 'gick' && sammanfattning.length > 0 && (
        <section className="card pad" style={{ flexBasis: '100%', order: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 17 }}>Så gick det</div>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
            {sammanfattning.length} {sammanfattning.length === 1 ? 'avdelning körd' : 'avdelningar körda'} · din etta vann {traff} {traff === 1 ? 'gång' : 'gånger'}
          </div>
          {sammanfattning.map((s) => (
            <div key={s.l.avd} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 0', borderTop: '1px solid #ebe8df', fontSize: 14 }}>
              <button onClick={() => onValjAvd?.(s.l.avd - 1)} className="muted" style={{ width: 54, fontSize: 13, border: 0, background: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', font: 'inherit' }}>{s.l.titel}</button>
              <div style={{ flex: 1, minWidth: 0 }}>
                {s.vinnare ? <>Vann: <b>{s.vinnare.nr} {s.vinnare.name}</b></> : <span className="muted">Ingen vinnare registrerad</span>}
                <div className="muted" style={{ fontSize: 12 }}>
                  {s.a.length ? `A-hästar topp 3: ${s.aTopp3.length} av ${s.a.length}` : 'Inga A-hästar'}
                  {s.etta && s.vinnarRank !== 0 ? ` · din etta ${s.etta.h.name} blev ${platsText(s.etta.h.resultat)}` : ''}
                </div>
              </div>
              {s.vinnare && s.vinnarRank >= 0 && (
                <span style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{s.vinnarGrupp && <Grupp g={s.vinnarGrupp} />} Rank {s.vinnarRank + 1}</span>
              )}
              {s.vinnare && s.vinnarRank < 0 && (
                <span style={{ fontSize: 12, fontWeight: 700, background: '#fde7d3', color: '#8a3b0a', borderRadius: 6, padding: '3px 7px', whiteSpace: 'nowrap' }}>Ej rankad</span>
              )}
            </div>
          ))}
          {missade.length > 0 && (
            <div style={{ marginTop: 10, background: '#fdf3ea', borderRadius: 10, padding: '10px 12px', fontSize: 14 }}>
              <b>Vinnare du inte hade med:</b> {missade.map((s) => s.vinnare.name).join(', ')}
              <div style={{ marginTop: 8 }}><Link href={nyLank} className="btn alt">Skriv rek om dem</Link></div>
            </div>
          )}
          <div style={{ marginTop: 10 }}><Link href={`/uppfoljning?game=${encodeURIComponent(spel.id)}`} style={{ fontSize: 14 }}>Hela uppföljningen →</Link></div>
        </section>
      )}
    </>
  );
}
