import { neon } from '@neondatabase/serverless';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/cron/statistik
// Förberäknar kusk×bana och spår×bana×startmetod från Neon-arkivet
// och sparar resultatet i Supabase så att modellen kan slå upp snabbt.
// Körs nattligen (t.ex. 03:00).
export async function GET(req) {
  const hemlig = process.env.CRON_SECRET;
  if (!hemlig || req.headers.get('authorization') !== `Bearer ${hemlig}`) {
    return Response.json({ error: 'ej behörig' }, { status: 401 });
  }
  if (!process.env.ARKIV_URL) {
    return Response.json({ error: 'ARKIV_URL saknas' }, { status: 500 });
  }

  const sql = neon(process.env.ARKIV_URL);
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false } }
  );

  const ut = { kusk: 0, spar: 0, fel: [] };

  try {
    // Kusk × bana (senaste 2 år)
    const kuskRader = await sql`
      select
        kusk_id,
        bana,
        round(avg(case when plats = 1 then 1.0 else 0 end)::numeric, 4) as vinst_procent,
        round(avg(plats)::numeric, 2) as snitt_plats,
        count(*)::int as antal
      from arkiv_starter
      where kusk_id is not null
        and bana is not null
        and plats is not null
        and plats < 9
        and datum >= (current_date - interval '2 years')
      group by kusk_id, bana
      having count(*) >= 5
    `;

    // Spår × bana × startmetod (senaste 2 år)
    const sparRader = await sql`
      select
        bana,
        startmetod,
        spar,
        round(avg(case when plats = 1 then 1.0 else 0 end)::numeric, 4) as vinst_procent,
        count(*)::int as antal
      from arkiv_starter
      where bana is not null
        and startmetod is not null
        and spar is not null
        and plats is not null
        and plats < 9
        and datum >= (current_date - interval '2 years')
      group by bana, startmetod, spar
      having count(*) >= 20
    `;

    const { data, error } = await db.rpc('cron_spara_statistik', {
      p_nyckel: hemlig,
      p_kusk: kuskRader,
      p_spar: sparRader
    });

    if (error) {
      ut.fel.push(error.message);
    } else {
      ut.kusk = data?.kusk || 0;
      ut.spar = data?.spar || 0;
    }
  } catch (e) {
    ut.fel.push(String(e.message || e));
  }

  return Response.json(ut);
}
