import { neon } from '@neondatabase/serverless';
import { createClient } from '@supabase/supabase-js';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/arkiv/starter?fran=2021-01-01&till=2021-01-08  (kräver inloggning)
// Starter ur arkivet i Neon för en period, för exporten med testdata. Högst några veckor per anrop.
export async function GET(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: anv } = token ? await db.auth.getUser(token) : { data: null };
  if (!anv?.user) return Response.json({ error: 'logga in' }, { status: 401 });
  if (!process.env.ARKIV_URL) return Response.json({ error: 'arkivet saknas' }, { status: 500 });
  const q = new URL(req.url).searchParams, fran = q.get('fran'), till = q.get('till');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fran || '') || !/^\d{4}-\d{2}-\d{2}$/.test(till || '')) return Response.json({ error: 'fran och till behövs' }, { status: 400 });
  if ((Date.parse(till) - Date.parse(fran)) / 864e5 > 31) return Response.json({ error: 'högst 31 dagar per anrop' }, { status: 400 });
  const sql = neon(process.env.ARKIV_URL);
  // to_jsonb ger datum som text och odds som tal, precis som Supabase
  const rader = await sql`select to_jsonb(a) as r from arkiv_starter a where datum >= ${fran} and datum < ${till} and struken = false order by race_id, hast_id`;
  return Response.json({ starter: rader.map((x) => x.r) });
}
