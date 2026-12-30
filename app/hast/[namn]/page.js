'use client';
import { FetText } from '@/components/RikText';
import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { rekarFor } from '@/lib/namn';
import HastInfo from '@/components/HastInfo';
import Tillbaka from '@/components/Tillbaka';
import BevakaKnapp from '@/components/BevakaKnapp';
import DelaRek from '@/components/DelaRek';
import { Stam } from '@/components/HastStatistik';
import DagensForutsattningar from '@/components/DagensForutsattningar';
import SnabbRek from '@/components/SnabbRek';
import { hastensStarter, startDetaljer } from '@/lib/travstat';
import { atgLopp } from '@/lib/atglank';
import { skrivenText, rattaFakta, horseKey, ratingClass, bokstav, betygFor, GRUPPER, fmtDate, fmtOdds, fmtProcent, fmtPengar } from '@/lib/rek';

const plats = (r) => (/^\d+$/.test(r || '') ? Number(r) : null);
const topp3 = (r) => plats(r) && plats(r) <= 3;
const klock = (t) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '');
const ORD = ['snabb ut', 'snabb iväg', 'autostart', 'volt', 'galopp', 'barfota', 'spets', 'rygg', 'dödens', 'satt fast', 'form', 'jänkare', 'tillägg', 'avslutning'];

function Nyckeltal({ varde, text, gron }) {
  return (
    <div className="card" style={{ padding: '14px 18px' }}>
      <div style={{ fontSize: 26, fontWeight: 700, color: gron ? '#14532d' : '#16352a' }}>{varde}</div>
      <div className="muted" style={{ fontSize: 13 }}>{text}</div>
    </div>
  );
}

// Formkurva: placering per start, odds ovanför punkten, spår och datum under. Äldst till vänster.
const REKFARG = { egen: '#e8833a', annan: '#5b8fd4', ingen: '#16352a' };
const rekTyp = (s) => (s.egen ? 'egen' : s.annan ? 'annan' : 'ingen');
const kortDatum = (d) => (d ? `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}` : '');
const platsText = (s) => (s.plats ? s.plats + ':a' : s.res === '0' ? 'oplac.' : s.res || '–');
const platsStil = (s) => ({ display: 'inline-block', minWidth: 28, textAlign: 'center', fontWeight: 800, fontSize: 12, padding: '2px 6px', borderRadius: 6,
  ...(s.plats && s.plats <= 3 ? { background: '#dcefe3', color: '#14532d' } : s.plats || s.res === '0' ? { background: '#ecebe6', color: '#3d4a44' } : { background: '#fbdada', color: '#8b1d1d' }) });

function Formkurva({ starter, vald, valj }) {
  if (starter.length < 2) return <div className="muted" style={{ fontSize: 13 }}>Kurvan visas när minst två starter har ett resultat.</div>;
  const x0 = 62, x1 = 448, yFor = (p) => (p ? 46 + (Math.min(p, 12) - 1) * 11.25 : 176); // 46 = luft ovanför för oddsen
  const steg = (x1 - x0) / (starter.length - 1);
  const pts = starter.map((s, i) => ({ x: x0 + i * steg, y: yFor(s.plats || (s.res === '0' ? 10 : null)), i, ...s }));
  return (
    <svg viewBox="0 0 480 238" width="100%" role="img" aria-label={`Placering i de ${starter.length} senaste starterna`} style={{ display: 'block', marginTop: 12, maxWidth: 620, overflow: 'visible' }}>
      <rect x="40" y="46" width="430" height="22.5" fill="#edf6f0" />
      {[1, 5, 9].map((p) => (
        <g key={p}><line x1="40" y1={yFor(p)} x2="470" y2={yFor(p)} stroke="#ebe8df" /><text x="32" y={yFor(p) + 4} fontSize="11" fill="#5b6b63" textAnchor="end">{p}:a</text></g>
      ))}
      <line x1="40" y1="176" x2="470" y2="176" stroke="#f3d6d6" strokeDasharray="4 4" />
      <text x="32" y="180" fontSize="11" fill="#8b1d1d" textAnchor="end">gal.</text>
      <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#16352a" strokeWidth="2.5" />
      {pts.map((p) => {
        const v = p.i === vald;
        return (
          <g key={p.i} onClick={() => valj(p.i)} style={{ cursor: 'pointer' }}>
            {p.odds && <text className="hk-odds" x={p.x} y={p.y - 14} fontSize="10" fontWeight="700" fill="#8a3b0a" textAnchor="middle" stroke="#fff" strokeWidth="3" paintOrder="stroke" strokeLinejoin="round">{fmtOdds(p.odds)}</text>}
            <circle cx={p.x} cy={p.y} r={v ? 11 : 9} fill={REKFARG[rekTyp(p)]} stroke={v ? '#e8833a' : '#fff'} strokeWidth={v ? 3 : 2} />
            <text x={p.x} y={p.y + 3.5} fontSize="10" fontWeight="800" fill="#fff" textAnchor="middle">{p.plats || (p.res === '0' ? '0' : '×')}</text>
            <text x={p.x} y="202" fontSize="10" fontWeight="700" fill="#1c1f1d" textAnchor="middle">{p.spar || ''}</text>
            {p.tillagg > 0 && <text x={p.x} y="212" fontSize="8.5" fontWeight="700" fill="#b4581a" textAnchor="middle">+{p.tillagg}</text>}
            <text x={p.x} y="226" fontSize="10" fill="#5b6b63" textAnchor="middle">{kortDatum(p.d)}</text>
          </g>
        );
      })}
      <text x="40" y="202" fontSize="10" fill="#5b6b63" textAnchor="end">spår</text>
      {pts.some((p) => p.tillagg > 0) && <text x="40" y="212" fontSize="8.5" fill="#b4581a" textAnchor="end">tillägg</text>}
      <text x="40" y="226" fontSize="10" fill="#5b6b63" textAnchor="end">datum</text>
    </svg>
  );
}

export default function Hast({ params }) {
  const { namn } = use(params);
  const name = decodeURIComponent(namn);
  const key = horseKey(name);
  const [reks, setReks] = useState(null);
  const [fakta, setFakta] = useState(null);
  const [nasta, setNasta] = useState(undefined);
  const [filter, setFilter] = useState('alla');
  const [redigerar, setRedigerar] = useState(null);
  const [valdStart, setValdStart] = useState(null);
  const [sparar, setSparar] = useState(false);
  const [historik, setHistorik] = useState(null);
  const [dbStarter, setDbStarter] = useState(null); // hästens starter i travdatabasen
  const [jamfor, setJamfor] = useState(null); // tidigare start att jämföra med dagens lopp
  const [skriver, setSkriver] = useState(false); // snabb rek om hästen öppen
  const [rekTick, setRekTick] = useState(0);
  const [visaAlla, setVisaAlla] = useState(false);

  useEffect(() => {
    (async () => {
      const by = await rekarFor([key]);
      setReks(by[key] || []);
      const { data } = await supabase.from('hastinfo').select('data, uppdaterad').eq('horse_kort', key).maybeSingle();
      setFakta(data);
      if (data?.data?.atgId) {
        fetch('/api/atg/historik?id=' + encodeURIComponent(data.data.atgId)).then((r) => r.json())
          .then((d) => setHistorik(d.starter && d.starter.length ? d.starter : null)).catch(() => {});
      }
    })();
    hastensStarter(key).then(setDbStarter).catch(() => setDbStarter([]));
    fetch('/api/atg/nasta?key=' + encodeURIComponent(key)).then((r) => r.json()).then((d) => setNasta(d.nasta || null)).catch(() => setNasta(null));
  }, [key]);
  useEffect(() => { if (!rekTick) return; rekarFor([key]).then((by) => setReks(by[key] || [])); }, [rekTick, key]);

  const egna = useMemo(() => (reks || []).filter((r) => !r.forfattare), [reks]);
  const visade = useMemo(() => (reks || []).filter((r) => filter === 'alla' || (filter === 'mina' ? !r.forfattare : !!r.forfattare)), [reks, filter]);

  const nyckel = useMemo(() => {
    const r1 = egna.filter((r) => r.rank === 1 && plats(r.result) != null || (r.rank === 1 && r.result === 'galopp'));
    const stark = egna.filter((r) => r.rating === 'Stark' && r.result && r.result !== 'struken');
    const forsta = egna.length ? egna.map((r) => r.race_date).filter(Boolean).sort()[0] : null;
    return {
      antal: egna.length, sedan: forsta?.slice(0, 4),
      r1: { n: r1.length, vann: r1.filter((r) => plats(r.result) === 1).length },
      stark: { n: stark.length, topp: stark.filter((r) => topp3(r.result)).length }
    };
  }, [egna]);

  const dbPerDag = useMemo(() => new Map((dbStarter || []).map((x) => [x.datum, x])), [dbStarter]);
  // ATG saknar ofta historik för utländska hästar. Då byggs kurvan av starterna i travdatabasen.
  const historikEllerDb = useMemo(() => {
    if (historik) return historik;
    const db = (dbStarter || []).filter((x) => x.res && x.res !== 'struken');
    if (db.length < 2) return null;
    return db.map((x) => ({ datum: x.datum, res: x.res, plats: x.plats || null, bana: x.bana, odds: x.odds, distans: x.distans, spar: x.spar,
      metod: x.startmetod || null, kusk: x.kusk, km: x.km_tid || null }));
  }, [historik, dbStarter]);
  const form = useMemo(() => {
    const historik = historikEllerDb;
    if (historik) {
      const rekDatum = new Map();
      for (const r of reks || []) if (r.race_date) rekDatum.set(r.race_date, rekDatum.get(r.race_date) === 'egen' || !r.forfattare ? 'egen' : 'annan');
      const rekText = new Map();
      for (const r of reks || []) if (r.race_date && r.comment && (!rekText.has(r.race_date) || !r.forfattare)) rekText.set(r.race_date, r);
      const lista = historik.slice(0, 10).reverse().map((h) => ({
        datum: fmtDate(h.datum), d: h.datum, plats: h.plats, res: h.res, odds: h.odds, bana: h.bana,
        spar: h.spar, tillagg: dbPerDag.get(h.datum)?.tillagg || null, distans: h.distans, metod: h.metod, kusk: h.kusk, km: h.km, rek: rekText.get(h.datum) || null,
        egen: rekDatum.get(h.datum) === 'egen', annan: rekDatum.get(h.datum) === 'annan', utanRek: !rekDatum.has(h.datum)
      }));
      const medOdds = lista.filter((s) => s.odds);
      return { lista, alla: true, snittOdds: medOdds.length ? medOdds.reduce((s, x) => s + Number(x.odds), 0) / medOdds.length : null,
        rekTopp3: lista.filter((s) => !s.utanRek && s.plats && s.plats <= 3).length,
        vinster: lista.filter((s) => s.plats === 1).length, rekVinster: lista.filter((s) => !s.utanRek && s.plats === 1).length, rekAntal: lista.filter((s) => !s.utanRek).length };
    }
    const perLopp = new Map();
    for (const r of reks || []) {
      if (!r.result || r.result === 'struken' || !r.race_date) continue;
      const k = r.race_date + (r.race || '');
      const f = perLopp.get(k);
      if (!f || (!f.egen && !r.forfattare)) perLopp.set(k, { datum: fmtDate(r.race_date), d: r.race_date, plats: plats(r.result), res: r.result, odds: r.odds,
        bana: r.track, spar: r.spar, distans: r.distans, metod: r.startmetod, rek: r, egen: !r.forfattare || f?.egen, annan: !!r.forfattare && !f?.egen });
    }
    const lista = [...perLopp.values()].sort((a, b) => a.d.localeCompare(b.d)).slice(-8);
    const medOdds = lista.filter((s) => s.odds);
    return {
      lista,
      snittOdds: medOdds.length ? medOdds.reduce((s, x) => s + Number(x.odds), 0) / medOdds.length : null,
      vinster: lista.filter((s) => s.plats === 1).length,
      rekAntal: lista.length, rekTopp3: lista.filter((s) => s.plats && s.plats <= 3).length
    };
  }, [reks, historikEllerDb, dbPerDag]);

  const ord = useMemo(() => {
    const text = egna.map((r) => (r.comment || '').toLowerCase()).join(' ');
    return ORD.map((o) => [o, (text.match(new RegExp(o, 'g')) || []).length]).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [egna]);

  async function sparaRedigering() {
    const { id, comment, rating, rank, result } = redigerar;
    setSparar(true);
    const u = { comment, rating: rating || null, rank: rank ? Number(rank) : null, result: result || null };
    const { error } = await supabase.from('reks').update(u).eq('id', id);
    setSparar(false);
    if (error) { window.alert('Kunde inte spara: ' + error.message); return; }
    setReks((r) => r.map((x) => (x.id === id ? { ...x, ...u } : x)));
    setRedigerar(null);
  }
  async function taBort(id) {
    if (!window.confirm('Ta bort reken? Den hamnar i papperskorgen i databasen.')) return;
    await supabase.from('reks').delete().eq('id', id);
    setReks((r) => r.filter((x) => x.id !== id));
    setRedigerar(null);
  }
  const dokumentLank = (r) => (r.source?.startsWith('app:') ? `/ny?game=${encodeURIComponent(r.source.slice(4))}&date=${r.race_date || ''}` : null);

  if (!reks) return <main className="muted">Laddar…</main>;

  const info = rattaFakta(fakta?.data, fakta?.uppdaterad);
  const visNamn = egna[0]?.horse || reks[0]?.horse || name;
  const under = info ? [info.alder && `${info.alder} år`, info.kon, (info.far || info.mor) && [info.far && `e. ${info.far}`, info.mor && `u. ${info.mor}${info.morfar ? ` (${info.morfar})` : ''}`].filter(Boolean).join(' – ')].filter(Boolean).join(' · ') : '';

  const formKort = (
      <div style={{ marginTop: 16 }}>
          <section className="card pad hk-form">
            <div className="hk-form-v">
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 18 }}>Form och odds</div>
              <div className="muted" style={{ fontSize: 13 }}>{form.alla ? `${form.lista.length} senaste starter` : `${form.lista.length} lopp med rek`}</div>
            </div>
            {form.lista.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 12 }}>
                {[[form.vinster, 'vinst'], [form.lista.filter((s) => s.plats && s.plats <= 3).length, 'topp 3'], [form.snittOdds ? fmtOdds(form.snittOdds) : '–', 'snittodds'],
                  [form.rekAntal ? `${form.rekTopp3} av ${form.rekAntal}` : '–', 'topp 3 med rek']].map(([v, t]) => (
                  <div key={t} style={{ background: '#f4f2ec', borderRadius: 10, padding: '8px 10px' }}>
                    <div style={{ fontSize: 19, fontWeight: 800 }}>{v}</div><div className="muted" style={{ fontSize: 12 }}>{t}</div>
                  </div>
                ))}
              </div>
            )}
            <Formkurva starter={form.lista} vald={valdStart} valj={setValdStart} />
            {form.lista.length > 1 && (
              <div className="flex" style={{ gap: 14, fontSize: 12, color: '#5b6b63', marginTop: 4 }}>
                {[['egen', 'din rek'], ['annan', 'annans rek'], ['ingen', 'ingen rek']].map(([k, t]) => (
                  <span key={k}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: REKFARG[k], verticalAlign: -1 }} /> {t}</span>
                ))}
                <span style={{ color: '#8a3b0a' }}>siffran ovanför = odds</span>
                <span><span style={{ display: 'inline-block', width: 14, height: 9, background: '#edf6f0', border: '1px solid #cfe6d7', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />grönt fält = topp 3</span>
              </div>
            )}
            </div>
            <div className="hk-form-h">
            {(() => {
              const v = form.lista[valdStart ?? form.lista.length - 1];
              if (!v) return null;
              return (
                <div className="hk-vald">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <b>{v.datum}{v.bana ? ' · ' + v.bana : ''}</b><span style={platsStil(v)}>{platsText(v)}</span>
                  </div>
                  <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                    {[v.spar && `Spår ${v.spar}`, v.distans && `${v.distans} m${v.metod ? ' ' + v.metod.toLowerCase() : ''}`, v.odds && `Odds ${fmtOdds(v.odds)}`, v.km && `km ${v.km}`, v.kusk].filter(Boolean).join(' · ')}
                  </div>
                  {(() => {
                    const db = (dbStarter || []).find((x) => x.datum === v.d && (!v.bana || x.bana === v.bana)) || (dbStarter || []).find((x) => x.datum === v.d);
                    const url = db && atgLopp(db.datum, db.bana, db.lopp_nr);
                    const det = startDetaljer(db);
                    if (db?.tillagg >= 20 && v.plats && v.plats <= 3) det.unshift(`★ Stark insats: ${v.plats}:a från +${db.tillagg} m`);
                    return db ? (
                      <div style={{ marginTop: 4 }}>
                        {det.length > 0 && <div className="muted" style={{ fontSize: 12.5 }}>{det.join(' · ')}</div>}
                        {url && <a href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', fontSize: 13, color: '#b4581a', marginTop: 4 }}>Loppet på ATG ↗</a>}
                        {nasta && !nasta.struken && (
                          <button onClick={() => { setJamfor(db); document.getElementById('jamfor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                            style={{ display: 'inline-block', marginLeft: url ? 14 : 0, marginTop: 4, background: 'none', border: 0, padding: 0, color: '#b4581a', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Jämför med dagens lopp →</button>
                        )}
                      </div>
                    ) : null;
                  })()}
                  <div style={{ fontSize: 13, marginTop: 6 }}>
                    {v.rek ? <>{v.rek.forfattare ? `${v.rek.forfattare}: ` : 'Din rek: '}”<FetText text={v.rek.comment} />”</> : v.utanRek || !v.rek ? 'Ingen rek för den här starten.' : ''}
                  </div>
                </div>
              );
            })()}
            {form.lista.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, tableLayout: 'fixed' }}>
                  <colgroup><col style={{ width: 66 }} /><col /><col style={{ width: 32 }} /><col style={{ width: 48 }} /><col style={{ width: 42 }} /><col style={{ width: 42 }} /><col style={{ width: 20 }} /></colgroup>
                  <thead>
                    <tr style={{ color: '#8a8576', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.03em', textAlign: 'left' }}>
                      <th style={{ padding: '4px 2px', fontWeight: 600 }}>Datum</th><th style={{ fontWeight: 600 }}>Bana</th><th style={{ fontWeight: 600, textAlign: 'center' }}>Spår</th>
                      <th style={{ fontWeight: 600, textAlign: 'right' }}>Dist</th><th style={{ fontWeight: 600, textAlign: 'center' }}>Plac</th><th style={{ fontWeight: 600, textAlign: 'right' }}>Odds</th><th style={{ fontWeight: 600, textAlign: 'center' }} title="Rek">R</th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.lista.map((s, i) => ({ s, i })).reverse().map(({ s, i }) => (
                      <tr key={i} onClick={() => setValdStart(i)} style={{ borderTop: '1px solid #f1efe8', cursor: 'pointer', background: i === (valdStart ?? form.lista.length - 1) ? '#fdf1e6' : undefined }}>
                        <td style={{ padding: '6px 6px 6px 2px', whiteSpace: 'nowrap' }}>{kortDatum(s.d)}<span style={{ color: '#8a8576' }}>{s.d ? ' ’' + s.d.slice(2, 4) : ''}</span></td>
                        <td style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: 4 }} title={s.bana || ''}>{s.bana || ''}</td>
                        <td style={{ textAlign: 'center', fontWeight: 700 }}>{s.spar || ''}{s.tillagg > 0 && <span style={{ fontSize: 11, color: '#b4581a', marginLeft: 3 }}>+{s.tillagg}</span>}</td>
                        <td style={{ textAlign: 'right', color: '#5b6b63', whiteSpace: 'nowrap' }}>{s.distans ? s.distans + (s.metod ? s.metod[0].toLowerCase() : '') : ''}</td>
                        <td style={{ textAlign: 'center' }}><span style={{ ...platsStil(s), minWidth: 0, padding: '2px 4px', fontSize: 11 }}>{s.plats ? s.plats + ':a' : /galopp/.test(s.res || '') ? 'gal' : s.res === '0' ? 'oplac.' : s.res || '–'}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#8a3b0a' }}>{s.odds ? fmtOdds(s.odds) : ''}</td>
                        <td style={{ textAlign: 'center' }}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: rekTyp(s) === 'ingen' ? 'transparent' : REKFARG[rekTyp(s)], border: rekTyp(s) === 'ingen' ? '1px solid #cfcabd' : 0 }} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
                      </div>
          </section>
      </div>
  );

  const allaRekar = (
    <div>
          <div className="flex" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 15 }}>Alla rekar</h3>
              {nyckel.antal > 0 && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{nyckel.antal} egna{nyckel.sedan ? ' sedan ' + nyckel.sedan : ''}{nyckel.r1.n ? ` · Rank 1 och vann ${nyckel.r1.vann} av ${nyckel.r1.n}` : ''}{nyckel.stark.n ? ` · A och topp 3 ${nyckel.stark.topp} av ${nyckel.stark.n}` : ''}</div>}
            </div>
            <div className="flex">
              {[['alla', 'Alla'], ['mina', 'Mina'], ['andras', 'Andras']].map(([v, t]) => (
                <button key={v} className={'chip' + (filter === v ? ' on' : '')} style={{ minHeight: 36 }} onClick={() => setFilter(v)}>{t}</button>
              ))}
            </div>
          </div>
          {visade.length === 0 && <div className="card pad muted">Inga rekar här ännu.</div>}
          <div style={{ position: 'relative', paddingLeft: 28 }}>
            {visade.length > 0 && <div style={{ position: 'absolute', left: 9, top: 8, bottom: 8, width: 2, background: '#dcd8cc' }} />}
            {visade.map((r) => {
              const t3 = topp3(r.result);
              const red = redigerar?.id === r.id;
              return (
                <div key={r.id} style={{ position: 'relative', marginBottom: 14 }}>
                  <div style={{ position: 'absolute', left: -26, top: 16, width: 16, height: 16, borderRadius: '50%', border: '3px solid #f4f2ec',
                    background: r.forfattare ? '#8fb3e3' : t3 ? '#16352a' : '#b8b2a3' }} />
                  <article className={'card' + (r.forfattare ? ' annan' : '')} style={{ padding: '14px 18px', ...(r.forfattare ? { borderColor: '#d5e2f3' } : {}) }}>
                    <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <div><b style={{ color: '#16352a' }}>{fmtDate(r.race_date)}</b> <span className="muted" style={{ fontSize: 13 }}>{[r.track, r.race, skrivenText(r)].filter(Boolean).join(' · ')}</span></div>
                      {r.result && (
                        <span style={{ fontWeight: 700, fontSize: 14, padding: '3px 10px', borderRadius: 8,
                          ...(t3 ? { background: '#dcefe3', color: '#14532d' } : /galopp|disk/.test(r.result) ? { background: '#fbdada', color: '#8b1d1d' } : { background: '#ecebe6', color: '#3d4a44' }) }}>
                          {plats(r.result) ? `${r.result}:a` : r.result}{r.odds ? ` · ${fmtOdds(r.odds)}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex" style={{ gap: 6, marginTop: 8 }}>
                      {r.forfattare && <span className="fran">Från {r.forfattare}</span>}
                      {r.rating && <span className={ratingClass(r.rating)}>{bokstav(r.rating)}</span>}
                      {r.rank && <span className="tag" style={{ background: '#16352a', color: '#fff' }}>Rank {r.rank}</span>}
                    </div>
                    {red ? (
                      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                        <textarea rows={Math.max(3, (redigerar.comment || '').split('\n').length + 1)} value={redigerar.comment}
                          onChange={(e) => setRedigerar({ ...redigerar, comment: e.target.value })} style={{ fontSize: 15, lineHeight: 1.5 }} autoFocus />
                        <div className="flex">
                          <select value={betygFor(bokstav(redigerar.rating)) || ''} onChange={(e) => setRedigerar({ ...redigerar, rating: e.target.value })} style={{ width: 150, padding: 8 }} aria-label="Bedömning">
                            <option value="">Ingen grupp</option>
                            {GRUPPER.map((g) => <option key={g} value={betygFor(g)}>{g}</option>)}
                          </select>
                          <select value={redigerar.rank || ''} onChange={(e) => setRedigerar({ ...redigerar, rank: e.target.value })} style={{ width: 120, padding: 8 }} aria-label="Rank">
                            <option value="">Ingen rank</option>
                            {Array.from({ length: 15 }, (_, i) => <option key={i + 1} value={i + 1}>Rank {i + 1}</option>)}
                          </select>
                          <input value={redigerar.result || ''} onChange={(e) => setRedigerar({ ...redigerar, result: e.target.value })} placeholder="Resultat" aria-label="Resultat" style={{ width: 110, padding: 8 }} />
                          <button className="btn" style={{ minHeight: 40 }} onClick={sparaRedigering} disabled={sparar}>{sparar ? 'Sparar…' : 'Spara'}</button>
                          <button className="btn alt" style={{ minHeight: 40 }} onClick={() => setRedigerar(null)}>Avbryt</button>
                          <button onClick={() => taBort(r.id)} style={{ background: 'none', border: 0, color: '#8b1d1d', fontSize: 14, cursor: 'pointer' }}>Ta bort</button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p style={{ margin: '8px 0 0', lineHeight: 1.5, whiteSpace: 'pre-line' }}><FetText text={r.comment} /></p>
                        <div className="flex" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                          <span className="muted" style={{ fontSize: 13 }}>
                            {[r.spar && `Spår ${r.spar}`, r.startmetod, r.distans && `${r.distans} m`, r.spelprocent != null && `Spelad ${fmtProcent(r.spelprocent)}`].filter(Boolean).join(' · ')}
                            {r.annanStavning ? ` · stavat ”${r.horse}”` : ''}
                          </span>
                          <span className="flex" style={{ gap: 14 }}>
                          <DelaRek hast={visNamn} rek={r} />
                          {dokumentLank(r) ? (
                            <Link href={dokumentLank(r)} style={{ fontSize: 13 }}>Ändra i dokumentet</Link>
                          ) : (
                            <button onClick={() => setRedigerar({ id: r.id, comment: r.comment || '', rating: r.rating || '', rank: r.rank || '', result: r.result || '' })}
                              style={{ background: 'none', border: 0, color: '#16352a', fontSize: 13, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>Ändra</button>
                          )}
                          </span>
                        </div>
                      </>
                    )}
                  </article>
                </div>
              );
            })}
          </div>
    </div>
  );

  // Rekar om hästen: de två senaste med text, och hela listan (med Ändra) när man trycker Visa alla
  const medText = (reks || []).filter((r) => r.comment?.trim());
  const rekarKort = (
    <section className="card pad hk2-rekar">
      <div className="hk2-kh"><h3>Rekar om hästen</h3>{(reks || []).length > 2 && <button onClick={() => setVisaAlla((x) => !x)} className="hk2-lank2" style={{ font: 'inherit', fontSize: 12.5, background: 'none', border: 0, cursor: 'pointer', padding: 0 }}>{visaAlla ? 'Visa färre' : `${(reks || []).length} rekar · Visa alla och ändra`}<svg className="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3.5L10.5 8 6 12.5" /></svg></button>}</div>
      {visaAlla ? <div style={{ marginTop: 4 }}>{allaRekar}</div> : medText.slice(0, 2).map((r) => (
        <div key={r.id} className="hk2-rk">
          <div className="hk2-rkh">
            {r.rating && <span className={'hk2-bet ' + (bokstav(r.rating) || '')}>{bokstav(r.rating)}</span>}
            {r.forfattare && <span className="fran">Från {r.forfattare}</span>}
            <span>{[fmtDate(r.race_date), r.track, r.result && (plats(r.result) ? r.result + ':a' : r.result), skrivenText(r)].filter(Boolean).join(' · ')}</span>
          </div>
          <div className="hk2-rkt">”<FetText text={r.comment} />”</div>
        </div>
      ))}
      {!visaAlla && !medText.length && <div className="muted" style={{ fontSize: 14 }}>{(reks || []).length ? 'Inga rekar med text, bara betyg. Tryck Visa alla för att se dem.' : 'Inga rekar om hästen ännu.'}</div>}
      {skriver ? (
        <div style={{ marginTop: 10 }}><SnabbRek hast={visNamn} nasta={nasta && !nasta.resultat ? nasta : null} stang={() => setSkriver(false)} sparad={() => { setSkriver(false); setRekTick((x) => x + 1); }} /></div>
      ) : (
        <button className="hk2-rkny" onClick={() => setSkriver(true)}>Skriv en rek om {visNamn} …</button>
      )}
    </section>
  );

return (
    <main style={{ maxWidth: 1216 }}>
      <Tillbaka />
      <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10, gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 'clamp(30px, 6vw, 48px)' }}>{visNamn}</h1>
          {under && <div className="muted" style={{ fontSize: 15, marginTop: 4 }}>{under}</div>}
          {info?.prispengar != null && <div className="muted" style={{ fontSize: 14, marginTop: 2 }}>{fmtPengar(info.prispengar)}{info?.livet?.starter != null ? ` · ${info.livet.starter} starter: ${info.livet.ettor ?? 0}-${info.livet.tvaor ?? 0}-${info.livet.treor ?? 0}` : ''}</div>}
        </div>
        <div className="flex" style={{ alignItems: 'flex-start' }}>
          <BevakaKnapp kort={horseKey(visNamn)} hast={visNamn} />
          <button type="button" className="btn orange" onClick={() => setSkriver((x) => !x)}>+ Skriv rek</button>
        </div>
      </div>
      {skriver && nasta === undefined && <SnabbRek hast={visNamn} nasta={nasta && !nasta.resultat ? nasta : null} stang={() => setSkriver(false)} sparad={() => { setSkriver(false); setRekTick((x) => x + 1); }} />}


      {nasta === undefined ? (
        <>
          <section className="df-hero df-laddar"><div className="df-etikett">Hämtar hästens lopp…</div><div className="df-lopp" style={{ opacity: .35 }}>Idag och de närmaste dagarna</div></section>
          {formKort}
        </>
      ) : (
        <div style={{ marginTop: 18 }}>
          <DagensForutsattningar starter={dbStarter} nasta={nasta} jamfor={jamfor} mitten={formKort} rekar={rekarKort} reks={reks} namn={visNamn} />
        </div>
      )}


      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 20, alignItems: 'flex-start' }}>

        <aside style={{ flex: '1 1 100%', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16, minWidth: 0, alignItems: 'start' }}>
          <Stam far={info?.far || dbStarter?.find((x) => x.far)?.far} morfar={info?.morfar || dbStarter?.find((x) => x.morfar)?.morfar} />
          {info && (
            <section className="card pad">
              <div style={{ fontWeight: 700, marginBottom: 10 }}>Fakta om hästen</div>
              <HastInfo info={info} kompakt />
              <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>Från ATG, uppdaterad {new Date(fakta.uppdaterad).toLocaleDateString('sv-SE')}</div>
            </section>
          )}
          {ord.length > 0 && (
            <section className="card pad">
              <div style={{ fontWeight: 700, marginBottom: 10 }}>Återkommer i dina rekar</div>
              <div className="flex">
                {ord.map(([o, n]) => <span key={o} style={{ background: '#16352a', color: '#fff', fontSize: 13, padding: '6px 12px', borderRadius: 8 }}>{o} ×{n}</span>)}
              </div>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
