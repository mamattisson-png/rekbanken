import { createClient } from '@supabase/supabase-js';
import { resultatForDatum } from '@/lib/atg';

export const preferredRegion = 'arn1'; // Stockholm
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// GET /api/atg/results?date=2026-12-12
// Fyller i resultat på den inloggade användarens rekar från det datumet.
export async function GET(req) {
  const date = new URL(req.url).searchParams.get('date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return Response.json({ error: 'date saknas' }, { status: 400 });
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!token) return Response.json({ error: 'inte inloggad' }, { status: 401 });

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false }
  });

  const { data: reks, error } = await db.from('reks').select('id, horse_kort, result, spar, odds')
    .eq('race_date', date).or('result.is.null,result.eq.,spar.is.null,odds.is.null');
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!reks.length) return Response.json({ date, saknade: 0, ifyllda: 0 });

  let karta;
  try {
    karta = await resultatForDatum(date, new Set(reks.map((r) => r.horse_kort)));
  } catch (e) {
    return Response.json({ date, error: 'Kunde inte hämta från ATG: ' + e.message }, { status: 502 });
  }

  // Hästar som inte hittades: datumet i dokumentet kan vara fel. Prova närliggande dagar.
  const traffar = new Map(reks.filter((r) => karta.has(r.horse_kort)).map((r) => [r.id, { hit: karta.get(r.horse_kort) }]));
  let kvar = reks.filter((r) => !traffar.has(r.id) && !r.result);
  let flyttade = 0;
  for (const off of [1, -1, 2, -2, 3, -3]) {
    if (!kvar.length) break;
    const d = new Date(date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + off);
    const alt = d.toISOString().slice(0, 10);
    if (alt >= new Date().toISOString().slice(0, 10)) continue;
    let altKarta;
    try { altKarta = await resultatForDatum(alt); } catch { continue; }
    const hits = kvar.filter((r) => altKarta.get(r.horse_kort)?.res);
    // Flytta bara om flera hästar pekar på samma dag (annars kan det vara en annan start)
    const ok = hits.length >= 2 ? hits.length >= Math.ceil(kvar.length * 0.3) : hits.length === 1 && kvar.length === 1 && Math.abs(off) === 1;
    if (!ok) continue;
    for (const r of hits) {
      const hit = altKarta.get(r.horse_kort);
      traffar.set(r.id, { hit, datum: alt, bana: hit.track });
      flyttade++;
    }
    kvar = kvar.filter((r) => !traffar.has(r.id));
  }

  const uppdateringar = [];
  for (const r of reks) {
    const t = traffar.get(r.id);
    if (!t) continue;
    const hit = t.hit;
    const u = {};
    if (t.datum) { u.race_date = t.datum; if (t.bana) u.track = t.bana; }
    if (hit.res && !r.result) u.result = hit.res;
    if (hit.spar && r.spar == null) Object.assign(u, { spar: hit.spar, start_nr: hit.start_nr, distans: hit.distans, startmetod: hit.startmetod });
    if (hit.odds && r.odds == null && hit.res) Object.assign(u, { odds: hit.odds, spelprocent: hit.spelprocent });
    if (Object.keys(u).length) uppdateringar.push({ id: r.id, u });
  }
  let ifyllda = 0;
  for (let i = 0; i < uppdateringar.length; i += 20) {
    const res = await Promise.all(uppdateringar.slice(i, i + 20).map(({ id, u }) => db.from('reks').update(u).eq('id', id)));
    ifyllda += res.filter((x) => !x.error).length;
  }
  return Response.json({ date, saknade: reks.length, ifyllda, flyttade, hastarHosAtg: karta.size });
}
