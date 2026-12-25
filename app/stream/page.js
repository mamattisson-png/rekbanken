'use client';
import { FetText } from '@/components/RikText';
import { bokstav, skrivenText } from '@/lib/rek';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { tillState, plockaRank } from '@/lib/anteckning';
import { rekarFor } from '@/lib/namn';
import { lasStreamInst, STANDARD } from '@/lib/streamInst';
import { forraStarter } from '@/lib/travsok';
import { marktaSpaningar, underlag, matchar } from '@/lib/spaning';
import { hamtaEgnaRekar, rakna, pct } from '@/lib/statistik';
import { raknaUppfoljning } from '@/lib/uppfoljning';
import { fmtDate, fmtOdds, fmtProcent, infoRad } from '@/lib/rek';

const FARG = { Stark: ['#dcefe3', '#14532d'], Intressant: ['#fde7d3', '#8a3b0a'], Neutral: ['#ecebe6', '#3d4a44'], Varning: ['#fbdada', '#8b1d1d'] };
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');
const datumText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' });
const pill = (b, stor) => ({ fontWeight: 800, borderRadius: 999, padding: stor ? '6px 18px' : '4px 12px', fontSize: stor ? 24 : 16, background: (FARG[b] || FARG.Neutral)[0], color: (FARG[b] || FARG.Neutral)[1] });
const resFarg = (r) => (/^[123]$/.test(r || '') ? '#8fe0ad' : /galopp|disk/.test(r || '') ? '#f59a9a' : '#f4f2ec');

function Stream() {
  const gameId = useSearchParams().get('game');
  const [spel, setSpel] = useState(null);
  const [ant, setAnt] = useState(null);
  const [hist, setHist] = useState({});
  const [avd, setAvd] = useState(1);
  const [i, setI] = useState(0);
  const [skala, setSkala] = useState(1);
  const [fel, setFel] = useState('');
  const [inst, setInst] = useState(STANDARD);
  const [vy, setVy] = useState('hastar'); // hastar | start | slut | stat | upp | system
  const [forra, setForra] = useState(new Map());
  const [spTaggar, setSpTaggar] = useState(new Map());
  const [stat, setStat] = useState(null);
  useEffect(() => { lasStreamInst().then(setInst); if (new URLSearchParams(window.location.search).get('vy') === 'upp') setVy('upp'); }, []);
  useEffect(() => { if (vy === 'stat' && !stat) hamtaEgnaRekar().then((r) => setStat(rakna(r, { period: '12m' }))); }, [vy, stat]);
  const acc = inst.farg || STANDARD.farg;

  // Skala 1920×1080 till fönstret (OBS: Browser Source 1920×1080)
  useEffect(() => {
    const f = () => setSkala(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  const hamta = useCallback(async () => {
    if (!gameId) return;
    const r = await fetch('/api/atg/omgang?game=' + encodeURIComponent(gameId)).then((x) => x.json()).catch(() => null);
    if (r?.error) setFel(r.error); else if (r) setSpel(r);
    const { data } = await supabase.from('anteckningar').select('text, meta, race_date, track').eq('game_id', gameId).maybeSingle();
    setAnt(data || { text: '', meta: {} });
  }, [gameId]);

  useEffect(() => { hamta(); const id = setInterval(hamta, 30000); return () => clearInterval(id); }, [hamta]);

  const st = useMemo(() => {
    if (!spel || !ant) return null;
    const p = plockaRank(ant.text || '');
    return { ...tillState(p.text, spel), rank: { ...p.rank, ...(ant.meta?.rank || {}) } };
  }, [spel, ant]);

  const upp = useMemo(() => (spel && ant ? raknaUppfoljning(spel, ant) : null), [spel, ant]);

  // Tidigare rekar om hästarna (inte från den här omgången)
  useEffect(() => {
    if (!spel) return;
    const keys = [...new Set(spel.lopp.flatMap((l) => l.hastar.map((h) => h.key)))];
    rekarFor(keys, {
      kolumner: 'horse_kort, horse, race_date, track, comment, result, source, forfattare, odds, created_at',
      filter: (q) => q.neq('source', 'app:' + gameId)
    }).then((by) => setHist(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.slice(0, 2)]))));
  }, [spel, gameId]);

  // Kuskbyten och märkta spaningar från travdatabasen
  const spelNyckel = spel ? spel.id : null;
  useEffect(() => {
    if (!spel || !ant?.race_date) return;
    const keys = [...new Set(spel.lopp.flatMap((l) => l.hastar.map((h) => h.key)))];
    forraStarter(keys, ant.race_date).then(setForra).catch(() => {});
    marktaSpaningar().then(async (sp) => {
      if (!sp.length) return;
      const { rader } = await underlag({ fran: ant.race_date, till: ant.race_date, bara: keys });
      const ut = new Map();
      for (const r of rader) for (const x of sp) if (matchar(x.villkor, r.fk)) ut.set(r.s.hast_kort, [...(ut.get(r.s.hast_kort) || []), x.namn]);
      setSpTaggar(ut);
    }).catch(() => {});
  }, [spelNyckel, ant?.race_date]);

  const lopp = spel?.lopp.find((l) => l.avd === avd);
  const lista = useMemo(() => {
    if (!lopp || !st) return [];
    const alla = lopp.hastar.filter((h) => !h.struken).map((h) => {
      const v = st[lopp.avd]?.hastar[h.nr] || {};
      return { ...h, rank: st.rank[lopp.avd + ':' + h.nr] || null, betyg: v.betyg, kommentar: v.kommentar, p: ant?.meta?.procent?.[lopp.avd + ':' + h.nr] || null };
    });
    const med = alla.filter((h) => h.rank || h.betyg || h.kommentar);
    return (med.length ? med : alla).sort((a, b) => ((a.rank ?? 99) - (b.rank ?? 99)) || (a.nr - b.nr));
  }, [lopp, st, ant]);

  const fokus = lista[Math.min(i, lista.length - 1)];
  const antalAvd = spel?.lopp.length || 0;

  useEffect(() => {
    const tangent = (e) => {
      if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); setI((x) => (x + 1 < lista.length ? x + 1 : x)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); setAvd((a) => Math.min(antalAvd, a + 1)); setI(0); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); setAvd((a) => Math.max(1, a - 1)); setI(0); }
      else if (/^[1-9]$/.test(e.key) && Number(e.key) <= antalAvd) { setAvd(Number(e.key)); setI(0); }
      else if (e.key === 'f') document.documentElement.requestFullscreen?.().catch(() => {});
      else if (e.key === '0' || e.key === 'Home') setVy('start');
      else if (e.key === 's' || e.key === 'S') setVy('stat');
      else if (e.key === 'e' || e.key === 'E' || e.key === 'End') setVy('slut');
      else if (e.key === 'u' || e.key === 'U') setVy('upp');
      else if (e.key === 'y' || e.key === 'Y') setVy('system');
      else if (e.key === 'Escape') setVy('hastar');
      if (/^(Arrow|[1-9]$| )/.test(e.key)) setVy('hastar');
    };
    window.addEventListener('keydown', tangent);
    return () => window.removeEventListener('keydown', tangent);
  }, [lista.length, antalAvd]);

  if (!gameId) return <main style={{ color: '#5b6b63', padding: 40 }}>Öppna stream-läget från <a href="/ny">Ny rek</a>.</main>;

  const historik = fokus ? hist[fokus.key] || [] : [];
  const bana = lopp?.bana || ant?.track || '';
  const not = st && lopp ? st[lopp.avd]?.not : '';

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0b1b15', overflow: 'hidden' }}>
      <div style={{ position: 'relative', width: 1920, height: 1080, transform: `scale(${skala})`, transformOrigin: 'top left', boxSizing: 'border-box', background: '#0f241c', color: '#f4f2ec', display: 'flex', flexDirection: 'column', padding: '48px 64px', gap: 32, fontFamily: 'Inter, system-ui, sans-serif' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: acc }}>
              {inst.program !== 'Rekbanken' ? inst.program + ' · ' : ''}{spel?.typ} {bana}{ant?.race_date ? ' · ' + datumText(ant.race_date) : ''}
            </div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 72, fontWeight: 700, lineHeight: 1.05, marginTop: 6 }}>{lopp?.titel || '…'}</div>
            <div style={{ fontSize: 26, color: '#a9bdb3', marginTop: 6 }}>
              {[lopp?.loppNr && `Lopp ${lopp.loppNr}`, lopp?.distans && `${lopp.distans} m`, lopp?.startmetod, lopp?.start && `Start ${klock(lopp.start)}`].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {spel?.lopp.map((l) => (
              <div key={l.avd} style={{ width: 52, height: 52, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 700,
                ...(l.avd === avd ? { background: acc, color: '#0f241c' } : { border: '2px solid #23493b', color: '#6f8a7e' }) }}>{l.avd}</div>
            ))}
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', gap: 40, minHeight: 0 }}>
          <div style={{ width: 560, flex: 'none', display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#a9bdb3', marginBottom: 4 }}>Min rankning</div>
            {lista.map((h, k) => {
              const on = fokus && h.nr === fokus.nr;
              return (
                <div key={h.nr} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 18px', borderRadius: 16,
                  background: on ? '#23493b' : '#16352a', border: on ? '2px solid #e8833a' : '2px solid transparent', opacity: on ? 1 : 0.75 }}>
                  <span style={{ width: 48, height: 48, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 800, flex: 'none',
                    background: on ? acc : '#0f241c', color: on ? '#0f241c' : '#f4f2ec' }}>{h.rank || '–'}</span>
                  <span style={{ flex: 1, fontSize: 28, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.nr} {h.name}</span>
                  {h.p != null && <span style={{ fontSize: 24, fontWeight: 800, color: '#f1b37a' }}>{h.p} %</span>}
                  {h.betyg && <span style={pill(h.betyg)}>{bokstav(h.betyg)}</span>}
                </div>
              );
            })}
          </div>

          {fokus ? (
            <div style={{ flex: 1, minWidth: 0, background: '#16352a', borderRadius: 28, padding: '48px 56px', display: 'flex', flexDirection: 'column', gap: 28, border: '2px solid #23493b' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                <div style={{ width: 120, height: 120, borderRadius: 24, background: acc, color: '#0f241c', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
                  <div style={{ fontSize: 18, fontWeight: 700, textTransform: 'uppercase' }}>{fokus.rank ? 'Rank' : 'Nr'}</div>
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 64, fontWeight: 700, lineHeight: 1 }}>{fokus.rank || fokus.nr}</div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 68, fontWeight: 700, lineHeight: 1.05 }}>{fokus.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 10, fontSize: 26, color: '#a9bdb3' }}>
                    {fokus.betyg && <span style={pill(fokus.betyg, true)}>{bokstav(fokus.betyg)}</span>}
                    <span>{[`Nr ${fokus.nr}`, fokus.spar && `Spår ${fokus.spar}`, fokus.kusk, fokus.odds && `Odds ${fmtOdds(fokus.odds)}`, fokus.spelprocent != null && `${spel.typ} ${fmtProcent(fokus.spelprocent)}`].filter(Boolean).join(' · ')}</span>
                  </div>
                </div>
              </div>
              {fokus.info && infoRad(fokus.info) && <div style={{ fontSize: 24, color: '#a9bdb3', marginTop: -12 }}>{infoRad(fokus.info)}</div>}
              {(fokus.p != null || (forra.get(fokus.key)?.kusk && fokus.kusk && forra.get(fokus.key).kusk !== fokus.kusk) || spTaggar.get(fokus.key)) && (
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: -8 }}>
                  {fokus.p != null && <span style={{ fontSize: 24, fontWeight: 800, background: '#f1b37a', color: '#0f241c', borderRadius: 12, padding: '6px 16px' }}>Min procent {fokus.p} %{fokus.spelprocent != null ? ` · spelad ${fmtProcent(fokus.spelprocent)}` : ''}</span>}
                  {forra.get(fokus.key)?.kusk && fokus.kusk && forra.get(fokus.key).kusk !== fokus.kusk && <span style={{ fontSize: 24, fontWeight: 700, background: '#fde7d3', color: '#8a3b0a', borderRadius: 12, padding: '6px 16px' }}>⇄ Ny kusk – förut {forra.get(fokus.key).kusk}</span>}
                  {(spTaggar.get(fokus.key) || []).map((n) => <span key={n} style={{ fontSize: 24, fontWeight: 700, background: acc, color: '#0f241c', borderRadius: 12, padding: '6px 16px' }}>⚡ {n}</span>)}
                </div>
              )}
              {fokus.kommentar && <div style={{ fontSize: 40, lineHeight: 1.4, fontWeight: 500, whiteSpace: 'pre-line' }}>”{fokus.kommentar}”</div>}
              {!fokus.kommentar && not && <div style={{ fontSize: 32, lineHeight: 1.4, color: '#c9d6cf', whiteSpace: 'pre-line' }}>{not}</div>}
              <div style={{ marginTop: 'auto' }}>
                <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: acc, marginBottom: 14 }}>Senast vi pratade om hästen</div>
                <div style={{ display: 'flex', gap: 16 }}>
                  {historik.length ? historik.map((x, k) => (
                    <div key={k} style={{ flex: 1, minWidth: 0, background: '#0f241c', borderRadius: 18, padding: '20px 24px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, color: '#a9bdb3' }}>
                        <span>{x.forfattare ? <b style={{ color: '#9cc0f0' }}>Från {x.forfattare} · </b> : null}{fmtDate(x.race_date)}{x.track ? ' · ' + x.track : ''}{skrivenText(x) ? ' · ' + skrivenText(x) : ''}</span>
                        {x.result && <span style={{ fontWeight: 700, color: resFarg(x.result) }}>{/^\d+$/.test(x.result) ? x.result + ':a' : x.result}{x.odds ? ` · ${fmtOdds(x.odds)}` : ''}</span>}
                      </div>
                      <div style={{ fontSize: 24, lineHeight: 1.4, marginTop: 8, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}><FetText text={x.comment} /></div>
                    </div>
                  )) : (
                    <div style={{ flex: 1, background: '#0f241c', borderRadius: 18, padding: '20px 24px', fontSize: 24, color: '#a9bdb3' }}>Första gången vi pratar om hästen.</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, color: '#6f8a7e' }}>{fel || 'Hämtar…'}</div>
          )}
        </div>
        {vy !== 'hastar' && (
          <div style={{ position: 'absolute', inset: 0, background: '#0f241c', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, padding: 80, boxSizing: 'border-box', textAlign: 'center' }}>
            {inst.logo && vy !== 'upp' && vy !== 'system' && <img src={inst.logo} alt="" style={{ maxHeight: 160, maxWidth: 600 }} />}
            {vy === 'system' && (() => {
              const sys = ant?.meta?.system;
              if (!sys) return <div style={{ fontSize: 40, color: '#a9bdb3' }}>Inget system sparat för omgången än. Bygg det under Bygg system.</div>;
              const kr = (n) => n.toLocaleString('sv-SE', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' kr';
              return (
                <>
                  <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: acc }}>Mitt system · {sys.typ} {bana}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(8, spel?.lopp.length || 7)}, 1fr)`, gap: 18, width: '100%', textAlign: 'left' }}>
                    {spel?.lopp.map((l) => {
                      const nr = sys.val?.[l.avd] || [];
                      return (
                        <div key={l.avd} style={{ background: '#16352a', borderRadius: 20, padding: '22px 20px', border: nr.length === 1 ? `3px solid ${acc}` : '2px solid #23493b' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 40, fontWeight: 700 }}>{l.avd}</span>
                            <span style={{ fontSize: 20, fontWeight: 800, color: nr.length === 1 ? acc : '#a9bdb3' }}>{nr.length === 1 ? 'SPIK' : `${nr.length} st`}</span>
                          </div>
                          {nr.map((n) => {
                            const h = l.hastar.find((x) => x.nr === n);
                            return <div key={n} style={{ fontSize: 24, marginTop: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><b>{n}</b> <span style={{ color: '#c9d6cf' }}>{h?.name || ''}</span></div>;
                          })}
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: 34, fontWeight: 700 }}>{sys.rader.toLocaleString('sv-SE')} rader · {kr(sys.kostnad)}</div>
                </>
              );
            })()}
            {vy === 'start' && (
              <>
                <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: acc }}>{inst.program}</div>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 110, fontWeight: 700, lineHeight: 1 }}>{inst.starttext}</div>
                <div style={{ fontSize: 44, color: '#c9d6cf' }}>{spel?.typ} {bana}{ant?.race_date ? ' · ' + datumText(ant.race_date) : ''}</div>
                <div style={{ display: 'flex', gap: 18, marginTop: 20 }}>
                  {spel?.lopp.map((l) => (
                    <div key={l.avd} style={{ background: '#16352a', borderRadius: 18, padding: '18px 22px', minWidth: 150 }}>
                      <div style={{ fontSize: 26, fontWeight: 700 }}>{l.titel}</div>
                      <div style={{ fontSize: 20, color: '#a9bdb3', marginTop: 4 }}>{[l.distans && `${l.distans} m`, klock(l.start)].filter(Boolean).join(' · ')}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
            {vy === 'slut' && (
              <>
                <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 120, fontWeight: 700, lineHeight: 1 }}>{inst.sluttext}</div>
                <div style={{ fontSize: 36, color: acc, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>{inst.program}</div>
              </>
            )}
            {vy === 'upp' && (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 26, alignItems: 'stretch', textAlign: 'left' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                  <div>
                    <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: acc }}>Uppföljning</div>
                    <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 64, fontWeight: 700 }}>{spel?.typ} {bana}{ant?.race_date ? ' · ' + datumText(ant.race_date) : ''}</div>
                  </div>
                  {upp && (
                    <div style={{ display: 'flex', gap: 24 }}>
                      <div style={{ background: '#16352a', borderRadius: 22, padding: '18px 28px' }}>
                        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 60, fontWeight: 700, color: acc, lineHeight: 1 }}>{upp.r1.av ? `${upp.r1.vann}/${upp.r1.av}` : '–'}</div>
                        <div style={{ fontSize: 22, color: '#c9d6cf' }}>Rank 1 vann</div>
                      </div>
                      <div style={{ background: '#16352a', borderRadius: 22, padding: '18px 28px' }}>
                        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 60, fontWeight: 700, color: '#8fe0ad', lineHeight: 1 }}>{upp.klara ? `${upp.topp3rank.ja}/${upp.klara}` : '–'}</div>
                        <div style={{ fontSize: 22, color: '#c9d6cf' }}>vinnare i min topp 3</div>
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 18 }}>
                  {upp?.avd.map((a) => (
                    <div key={a.avd} style={{ background: '#16352a', borderRadius: 22, padding: '20px 24px', border: a.domTyp === 'trff' ? `3px solid ${acc}` : '3px solid #23493b' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 30, fontWeight: 700 }}>{a.titel}</span>
                        {a.dom && <span style={{ fontSize: 17, fontWeight: 800, padding: '4px 12px', borderRadius: 999, ...(a.domTyp === 'trff' ? { background: acc, color: '#0f241c' } : a.domTyp === 'nara' ? { background: '#dcefe3', color: '#14532d' } : { background: '#fde7d3', color: '#8a3b0a' }) }}>{a.domTyp === 'trff' ? 'Träff' : a.domTyp === 'nara' ? 'Nära' : 'Skräll'}</span>}
                      </div>
                      <div style={{ fontSize: 22, color: '#a9bdb3', marginTop: 12 }}>Vinnare</div>
                      <div style={{ fontSize: 28, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.vinnare ? `${a.vinnare.nr} ${a.vinnare.name}` : 'Ej klart'}</div>
                      <div style={{ fontSize: 22, color: '#a9bdb3' }}>{a.vinnare?.odds ? fmtOdds(a.vinnare.odds) : ''}{a.vinnare?.rank ? ` · min rank ${a.vinnare.rank}` : ''}</div>
                      {a.r1 && <div style={{ fontSize: 20, marginTop: 10, color: '#c9d6cf' }}>Min Rank 1: {a.r1.name} · {a.r1.plats ? `${a.r1.plats}:a` : a.r1.resultat || '–'}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {vy === 'stat' && (
              <>
                <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: acc }}>Träffsäkerhet · senaste året</div>
                {!stat ? <div style={{ fontSize: 40, color: '#a9bdb3' }}>Räknar…</div> : (
                  <div style={{ display: 'flex', gap: 40, marginTop: 10 }}>
                    {[...stat.rank.slice(0, 3), ...stat.betyg.filter((b) => b.rubrik.startsWith('A'))].map((r) => (
                      <div key={r.rubrik} style={{ background: '#16352a', borderRadius: 28, padding: '36px 44px', minWidth: 300, border: '2px solid #23493b' }}>
                        <div style={{ fontSize: 34, fontWeight: 700 }}>{r.rubrik}</div>
                        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 110, fontWeight: 700, color: acc, lineHeight: 1.1, marginTop: 10 }}>{r.n ? pct(r.vinstPct) : '–'}</div>
                        <div style={{ fontSize: 26, color: '#c9d6cf' }}>vinner</div>
                        <div style={{ fontSize: 30, marginTop: 14 }}>{r.n ? `${pct(r.topp3Pct)} topp 3` : 'Inga lopp än'}</div>
                        <div style={{ fontSize: 20, color: '#6f8a7e', marginTop: 8 }}>{r.n} lopp</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, color: '#6f8a7e' }}>
          <span>{inst.program}</span>
          <span>{fokus ? `${Math.min(i, lista.length - 1) + 1} / ${lista.length}` : ''}</span>
        </div>
      </div>
    </div>
  );
}

export default function Sida() {
  return <Suspense fallback={null}><Stream /></Suspense>;
}
