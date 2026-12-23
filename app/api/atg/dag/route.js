import { travstarterForDatum } from '@/lib/atg';
import { adminDb, inloggad, sparaDag } from '@/lib/serverdb';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/atg/dag?date=2026-12-12 -> alla svenska travstarter den dagen (för travdatabasen)
// Med serverns nyckel sparar servern dagen själv och svarar bara med antal (sparat: true).
// Utan nyckeln skickas starterna tillbaka och webbläsaren sparar dem (gamla sättet).
export async function GET(req) {
  const date = new URL(req.url).searchParams.get('date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return Response.json({ error: 'date saknas' }, { status: 400 });
  const db = adminDb();
  if (db && !(await inloggad(req))) return Response.json({ error: 'inte inloggad' }, { status: 401 });
  let r;
  try {
    r = await travstarterForDatum(date);
  } catch (e) {
    return Response.json({ error: 'Kunde inte hämta från ATG: ' + e.message }, { status: 502 });
  }
  if (!db) return Response.json(r);
  try {
    await sparaDag(db, r);
  } catch (e) {
    return Response.json({ error: 'Kunde inte spara: ' + e.message }, { status: 500 });
  }
  return Response.json({ datum: r.datum, lopp: r.lopp, saknade: r.saknade, antal: r.starter.length, sparat: true });
}
