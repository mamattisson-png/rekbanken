import { createClient } from '@supabase/supabase-js';
import { spelForDatum, hamtaSpel } from '@/lib/atg';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/cron/odds  (körs av Vercel på schema, se vercel.json)
// Sparar ett oddsögonblick för dagens spel som inte har startat, även när ingen har Rekbanken öppen.
// Underlaget används för att se var pengarna går in före start.
export async function GET(req) {
  const hemlig = process.env.CRON_SECRET;
  if (!hemlig || req.headers.get('authorization') !== `Bearer ${hemlig}`) return Response.json({ error: 'ej behörig' }, { status: 401 });
  const datum = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const nu = Date.now();
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const tid = new Date().toISOString();
  const ut = { datum, spel: 0, rader: 0, fel: [] };
  let lista = [];
  try { lista = await spelForDatum(datum); } catch (e) { return Response.json({ ...ut, fel: ['kalendern: ' + e.message] }, { status: 502 }); }
  for (const s of lista) {
    try {
      const spel = await hamtaSpel(s.id);
      const forsta = spel.lopp.map((l) => l.start).filter(Boolean).sort()[0];
      if (!forsta || new Date(forsta).getTime() < nu) continue; // spelet har stängt
      const rader = spel.lopp.flatMap((l) => l.hastar.filter((h) => !h.struken && (h.odds || h.spelprocent != null))
        .map((h) => ({ spel_id: spel.id, avd: l.avd, nr: h.nr, tid, odds: h.odds || null, procent: h.spelprocent ?? null })));
      if (!rader.length) continue;
      const { data, error } = await db.rpc('cron_spara_odds', { p_nyckel: hemlig, p_rader: rader });
      if (error) { ut.fel.push(s.id + ': ' + error.message); continue; }
      ut.spel++; ut.rader += Number(data) || 0;
    } catch (e) { ut.fel.push(s.id + ': ' + e.message); }
  }
  return Response.json(ut);
}
