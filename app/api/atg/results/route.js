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

  const { data: reks, error } = await db.from('reks').select('id, horse_key, result, spar')
    .eq('race_date', date).or('result.is.null,result.eq.,spar.is.null');
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!reks.length) return Response.json({ date, saknade: 0, ifyllda: 0 });

  let karta;
  try {
    karta = await resultatForDatum(date, new Set(reks.map((r) => r.horse_key)));
  } catch (e) {
    return Response.json({ date, error: 'Kunde inte hämta från ATG: ' + e.message }, { status: 502 });
  }

  const uppdateringar = [];
  for (const r of reks) {
    const hit = karta.get(r.horse_key);
    if (!hit) continue;
    const u = {};
    if (hit.res && !r.result) u.result = hit.res;
    if (hit.spar && r.spar == null) Object.assign(u, { spar: hit.spar, start_nr: hit.start_nr, distans: hit.distans, startmetod: hit.startmetod });
    if (Object.keys(u).length) uppdateringar.push({ id: r.id, u });
  }
  let ifyllda = 0;
  for (let i = 0; i < uppdateringar.length; i += 20) {
    const res = await Promise.all(uppdateringar.slice(i, i + 20).map(({ id, u }) => db.from('reks').update(u).eq('id', id)));
    ifyllda += res.filter((x) => !x.error).length;
  }
  return Response.json({ date, saknade: reks.length, ifyllda, hastarHosAtg: karta.size });
}
