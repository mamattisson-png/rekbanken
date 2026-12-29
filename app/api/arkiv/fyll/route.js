import { neon } from '@neondatabase/serverless';
import { travstarterForDatum } from '@/lib/atg';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/arkiv/fyll  (körs varannan minut av Supabase pg_cron, se supabase/arkiv.sql)
// Fyller arkivet i Neon med äldre travdagar, en dag i taget bakåt från SLUT till START.
// Lugnt tempo mot ATG: högst några dagar per anrop. När allt är hämtat gör den ingenting.
const SLUT = '2023-12-31';   // Supabase har de senaste tre åren; arkivet tar allt före
const START = '2011-06-01';  // ATG har inga hela dagar före ungefär här
const minus = (d) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };

export async function GET(req) {
  const hemlig = process.env.CRON_SECRET;
  if (!hemlig || req.headers.get('authorization') !== `Bearer ${hemlig}`) return Response.json({ error: 'ej behörig' }, { status: 401 });
  if (!process.env.ARKIV_URL) return Response.json({ error: 'ARKIV_URL saknas i Vercel' }, { status: 500 });
  const sql = neon(process.env.ARKIV_URL);
  const t0 = Date.now(), ut = [];
  while (Date.now() - t0 < 35000 && ut.length < 3) {
    const [r] = await sql`select min(datum)::text as forsta from arkiv_dagar`;
    const datum = r?.forsta ? minus(r.forsta) : SLUT;
    if (datum < START) return Response.json({ klart: true, ut });
    try {
      const dag = await travstarterForDatum(datum);
      const rader = dag.starter.filter((s) => s.race_id && s.hast_id && s.hast && s.hast_kort);
      for (let i = 0; i < rader.length; i += 400) {
        await sql`insert into arkiv_starter select * from jsonb_populate_recordset(null::arkiv_starter, ${JSON.stringify(rader.slice(i, i + 400))}::jsonb) on conflict do nothing`;
      }
      await sql`insert into arkiv_dagar (datum, lopp, starter, fel) values (${datum}, ${dag.lopp}, ${rader.length}, ${dag.fel || dag.saknade ? `fel ${dag.fel}, saknade ${dag.saknade}` : null}) on conflict (datum) do update set lopp = excluded.lopp, starter = excluded.starter, fel = excluded.fel, hamtad = now()`;
      ut.push({ datum, lopp: dag.lopp, starter: rader.length });
    } catch (e) {
      // Dagen gick inte att hämta: markera den och gå vidare, den kan provas igen senare
      await sql`insert into arkiv_dagar (datum, lopp, starter, fel) values (${datum}, 0, 0, ${String(e.message).slice(0, 300)}) on conflict (datum) do update set fel = excluded.fel, hamtad = now()`;
      ut.push({ datum, fel: e.message });
    }
  }
  return Response.json({ ut });
}
