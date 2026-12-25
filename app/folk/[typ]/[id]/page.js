'use client';
import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import Tillbaka from '@/components/Tillbaka';
import { allaStarter, forraStarter } from '@/lib/travsok';
import { horseKey, bokstav, ratingClass, fmtDate, fmtOdds } from '@/lib/rek';

// Kusk- eller tränarkort: nyckeltal, form, statistik per bana och spår, och dina rekar på deras hästar
const idag = () => new Date().toLocaleDateString('sv-SE');
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const fmtPct = (v) => String(v).replace('.', ',') + ' %';
const Plac = ({ r }) => {
  const p = r.plats;
  return (
    <span title={`${fmtDate(r.datum)} · ${r.bana} · ${r.hast}`} style={{ display: 'inline-grid', placeItems: 'center', minWidth: 28, height: 28, borderRadius: 14, fontSize: 13, fontWeight: 700,
      background: p === 1 ? '#16352a' : p && p <= 3 ? '#a7d3b5' : '#ecebe6', color: p === 1 ? '#fff' : '#1c1f1d' }}>{p || (r.res === 'galopp' ? 'g' : r.res === 'disk' ? 'd' : '–')}</span>
  );
};
const Ruta = ({ t, v, u }) => (
  <div style={{ background: '#f4f2ec', borderRadius: 10, padding: '10px 12px' }}>
    <div className="muted" style={{ fontSize: 12 }}>{t}</div>
    <div style={{ fontSize: 21, fontWeight: 700 }}>{v}</div>
    {u && <div className="muted" style={{ fontSize: 12 }}>{u}</div>}
  </div>
);

export default function Folk({ params }) {
  const { typ, id: rawId } = use(params);
  const id = decodeURIComponent(rawId);
  const [starter, setStarter] = useState(null);
  const [rekar, setRekar] = useState([]);
  const [fel, setFel] = useState('');
  const [forra, setForra] = useState(new Map());

  useEffect(() => {
    allaStarter(typ, id).then(setStarter).catch((e) => setFel(e.message));
    const ettAr = new Date(); ettAr.setFullYear(ettAr.getFullYear() - 1);
    supabase.from('reks').select('horse, race_date, rating, comment, result, forfattare').is('forfattare', null)
      .gte('race_date', ettAr.toLocaleDateString('sv-SE')).limit(5000).then(({ data }) => setRekar(data || []));
  }, [typ, id]);

  const s = useMemo(() => {
    if (!starter) return null;
    const d = idag();
    const gjorda = starter.filter((r) => r.datum < d && !r.struken && (r.plats || r.res));
    const kommande = starter.filter((r) => r.datum >= d && !r.struken).sort((a, b) => a.datum.localeCompare(b.datum));
    const namn = starter[0] ? (typ === 'kusk' ? starter[0].kusk : starter[0].tranare) : id;
    const segrar = gjorda.filter((r) => r.plats === 1).length;
    const topp3 = gjorda.filter((r) => r.plats && r.plats <= 3).length;
    const vinnOdds = gjorda.filter((r) => r.plats === 1 && r.odds);
    const trettio = new Date(); trettio.setDate(trettio.getDate() - 30);
    const t30 = gjorda.filter((r) => r.datum >= trettio.toLocaleDateString('sv-SE'));
    // Per bana
    const banor = {};
    for (const r of gjorda) { const b = (banor[r.bana || '–'] ||= { n: 0, v: 0, p: 0 }); b.n++; if (r.plats === 1) b.v++; if (r.plats && r.plats <= 3) b.p++; }
    const perBana = Object.entries(banor).sort((a, b) => b[1].n - a[1].n).slice(0, 6);
    // Per spår, bilstart
    const spar = {};
    for (const r of gjorda) { if (r.startmetod !== 'Auto' || !r.spar || r.spar > 8) continue; const x = (spar[r.spar] ||= { n: 0, p: 0 }); x.n++; if (r.plats && r.plats <= 3) x.p++; }
    // Kusk + tränare: för en kusk per tränare, för en tränare per kusk
    const samm = {};
    for (const r of gjorda) {
      const [annanId, annanNamn] = typ === 'kusk' ? [r.tranare_id, r.tranare] : [r.kusk_id, r.kusk];
      if (!annanNamn) continue;
      const x = (samm[annanNamn] ||= { namn: annanNamn, id: annanId && String(annanId) !== '0' ? annanId : annanNamn, n: 0, v: 0, p: 0 }); x.n++; if (r.plats === 1) x.v++; if (r.plats && r.plats <= 3) x.p++;
    }
    const samarbeten = Object.values(samm).sort((a, b) => b.n - a.n).slice(0, 8);
    // Dina rekar på hästar personen körde eller tränade samma dag
    const startPa = new Map(gjorda.map((r) => [r.hast_kort + '|' + r.datum, r]));
    const mina = rekar.map((k) => ({ k, r: startPa.get(horseKey(k.horse) + '|' + k.race_date) })).filter((x) => x.r)
      .sort((a, b) => b.r.datum.localeCompare(a.r.datum));
    const aRek = mina.filter((x) => bokstav(x.k.rating) === 'A');
    return {
      namn, gjorda, kommande, segrar, topp3, t30, perBana, spar, samarbeten,
      snittOdds: vinnOdds.length ? vinnOdds.reduce((t, r) => t + Number(r.odds), 0) / vinnOdds.length : null,
      mina, aRek, aVann: aRek.filter((x) => x.r.plats === 1).length, aTopp3: aRek.filter((x) => x.r.plats && x.r.plats <= 3).length
    };
  }, [starter, rekar, typ, id]);

  useEffect(() => {
    if (!s?.kommande.length) return;
    forraStarter([...new Set(s.kommande.map((r) => r.hast_kort))], idag()).then(setForra).catch(() => {});
  }, [s]);

  const roll = typ === 'kusk' ? 'Kusk' : 'Tränare';
  return (
    <main style={{ maxWidth: 1216 }}>
      <Tillbaka />
      {fel && <div className="msg err" style={{ marginTop: 16 }}>{fel}</div>}
      {!s && !fel && <div className="muted" style={{ marginTop: 20 }}>Hämtar…</div>}
      {s && (
        <>
          <div className="eyebrow" style={{ marginTop: 10 }}>{roll}kort</div>
          <h1 style={{ fontSize: 'clamp(30px, 6vw, 46px)' }}>{s.namn}</h1>
          <div className="muted">{s.gjorda.length} starter det senaste året i travdatabasen{s.gjorda[0] ? ` · senast ${fmtDate(s.gjorda[0].datum)} på ${s.gjorda[0].bana}` : ''}</div>

          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 18 }}>
            <section className="card pad" style={{ flex: '1.3 1 560px', minWidth: 0 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                <Ruta t="Starter" v={s.gjorda.length} u={`${s.segrar} segrar`} />
                <Ruta t="Vinst" v={fmtPct(pct(s.segrar, s.gjorda.length))} />
                <Ruta t="Topp 3" v={fmtPct(pct(s.topp3, s.gjorda.length))} />
                <Ruta t="Senaste 30 dagar" v={fmtPct(pct(s.t30.filter((r) => r.plats === 1).length, s.t30.length))} u={`vinst på ${s.t30.length} starter`} />
                {s.snittOdds && <Ruta t="Snittodds vid seger" v={fmtOdds(s.snittOdds)} />}
              </div>

              <div style={{ marginTop: 18 }}>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>Senaste 12 starterna <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>· nyast till vänster</span></div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{s.gjorda.slice(0, 12).map((r) => <Plac key={r.race_id + r.hast_kort} r={r} />)}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 22, marginTop: 20 }}>
                <div>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Vinstprocent per bana</div>
                  {s.perBana.map(([b, x]) => {
                    const v = pct(x.v, x.n);
                    return (
                      <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, margin: '6px 0' }}>
                        <span style={{ width: 90, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b}</span>
                        <div style={{ flex: 1, height: 10, background: '#ebe8df', borderRadius: 5 }}><div className="stapel" style={{ width: `${Math.min(100, v * 2.5)}%`, height: '100%', background: '#16352a', borderRadius: 5 }} /></div>
                        <b style={{ width: 56, textAlign: 'right', whiteSpace: 'nowrap' }}>{fmtPct(v)}</b>
                        <span className="muted" style={{ width: 58, fontSize: 12 }}>{x.n} start</span>
                      </div>
                    );
                  })}
                </div>
                <div>
                  <div style={{ fontWeight: 600, marginBottom: 6 }}>Topp 3 per startspår, bilstart</div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 130 }}>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
                      const x = s.spar[n] || { n: 0, p: 0 }, v = Math.round(pct(x.p, x.n));
                      return (
                        <div key={n} title={`${x.p} av ${x.n}`} style={{ flex: 1, textAlign: 'center', fontSize: 12 }}>
                          <div style={{ fontWeight: 700 }}>{x.n ? v + '%' : '–'}</div>
                          <div style={{ height: Math.max(2, v * 1.6), background: n <= 3 ? '#16352a' : '#a7d3b5', borderRadius: '4px 4px 0 0' }} />
                          <div className="muted">{n}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            <section style={{ flex: '1 1 420px', minWidth: 0, display: 'grid', gap: 16 }}>
              <div className="card pad">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ fontWeight: 700, fontSize: 17 }}>Dina rekar på {typ === 'kusk' ? 'hästar han körde' : 'hans hästar'}</div>
                  {s.aRek.length > 0 && <div className="muted" style={{ fontSize: 13 }}>A-hästar: <b style={{ color: '#16352a' }}>{s.aVann} vann</b>, {s.aTopp3} topp 3 av {s.aRek.length}</div>}
                </div>
                {!s.mina.length && <div className="muted" style={{ marginTop: 8 }}>Inga rekar på hästar {typ === 'kusk' ? 'han körde' : 'han tränade'} det senaste året.</div>}
                {s.mina.slice(0, 12).map(({ k, r }, i) => {
                  const g = bokstav(k.rating);
                  const ok = g === 'A' ? r.plats && r.plats <= 3 : g === 'C' ? !(r.plats && r.plats <= 3) : null;
                  return (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '26px 1fr auto', gap: 10, alignItems: 'start', padding: '9px 0', borderTop: '1px solid #ebe8df', fontSize: 14 }}>
                      {g ? <span className={ratingClass(k.rating)}>{g}</span> : <span />}
                      <div style={{ minWidth: 0 }}>
                        <Link href={'/hast/' + encodeURIComponent(r.hast)} style={{ fontWeight: 700, textDecoration: 'none' }}>{r.hast}</Link>
                        <span className="muted" style={{ fontSize: 12 }}> · {fmtDate(r.datum)} {r.bana}</span>
                        {k.comment && <div className="muted" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>”{k.comment}”</div>}
                      </div>
                      <span style={{ fontWeight: 700, whiteSpace: 'nowrap', color: ok === true ? '#1f7a45' : ok === false ? '#b42318' : '#1c1f1d' }}>
                        {r.plats ? `${r.plats}:a` : r.res || '–'}{r.odds ? ` · ${fmtOdds(r.odds)}` : ''}{ok === true ? ' ✓' : ok === false ? ' ✗' : ''}
                      </span>
                    </div>
                  );
                })}
                {s.mina.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>✓ = bedömningen stämde (A topp 3, C utanför topp 3)</div>}
              </div>

              {s.samarbeten.length > 0 && (
                <div className="card pad">
                  <div style={{ fontWeight: 700, fontSize: 17 }}>{typ === 'kusk' ? 'Tränare han kör för' : 'Kuskar för hans hästar'}</div>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Vinstprocent tillsammans, jämfört med {fmtPct(pct(s.segrar, s.gjorda.length))} totalt för {s.namn}</div>
                  {s.samarbeten.map((x) => {
                    const v = pct(x.v, x.n), tot = pct(s.segrar, s.gjorda.length);
                    return (
                      <div key={x.namn} style={{ display: 'flex', gap: 10, padding: '7px 0', borderTop: '1px solid #ebe8df', fontSize: 14, alignItems: 'center' }}>
                        {x.id ? <Link href={`/folk/${typ === 'kusk' ? 'tranare' : 'kusk'}/${encodeURIComponent(x.id)}`} style={{ flex: 1, fontWeight: 600, textDecoration: 'none' }}>{x.namn}</Link> : <span style={{ flex: 1, fontWeight: 600 }}>{x.namn}</span>}
                        <span className="muted" style={{ fontSize: 13 }}>{x.n} st · {x.v} segrar</span>
                        <b style={{ width: 62, textAlign: 'right', color: x.n >= 5 && v > tot ? '#14532d' : x.n >= 5 && v < tot ? '#b42318' : '#1c1f1d' }}>{fmtPct(v)}</b>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="card pad">
                <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 4 }}>Kommande starter</div>
                {!s.kommande.length && <div className="muted">Inga anmälda starter de närmaste dagarna.</div>}
                {s.kommande.slice(0, 10).map((r) => (
                  <div key={r.race_id + r.hast_kort} style={{ display: 'flex', gap: 10, padding: '8px 0', borderTop: '1px solid #ebe8df', fontSize: 14, flexWrap: 'wrap' }}>
                    <Link href={'/hast/' + encodeURIComponent(r.hast)} style={{ fontWeight: 700, minWidth: 130, textDecoration: 'none' }}>{r.hast}</Link>
                    <span className="muted" style={{ flex: 1 }}>{fmtDate(r.datum)} · {r.bana}{r.lopp_nr ? ` lopp ${r.lopp_nr}` : ''}{r.startnr ? ` · nr ${r.startnr}` : ''}</span>
                    <span className="muted">{typ === 'kusk' ? r.tranare : r.kusk}</span>
                    {forra.get(r.hast_kort)?.kusk && r.kusk && forra.get(r.hast_kort).kusk !== r.kusk && (
                      <span style={{ width: '100%', fontSize: 12, fontWeight: 700, color: '#8a3b0a' }}>⇄ {typ === 'kusk' ? 'Tar över' : 'Ny kusk'} efter {forra.get(r.hast_kort).kusk}</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
