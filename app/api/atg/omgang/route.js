import { spelForDatum, hamtaSpel, rataStart } from '@/lib/atg';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';

// GET /api/atg/omgang?date=2026-12-12  -> dagens spelformer
// GET /api/atg/omgang?game=V75_2026-12-12_23_5 -> avdelningar och hästar
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  try {
    if (q.get('game') && q.get('raw')) return Response.json(await rataStart(q.get('game')));
    // Kort cache i Vercels nätverk: odds och strykningar är högst 15 sekunder gamla, och alla användare delar samma svar
    if (q.get('game')) return Response.json(await hamtaSpel(q.get('game')), { headers: { 'Cache-Control': 's-maxage=15, stale-while-revalidate=60' } });
    const date = q.get('date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return Response.json({ error: 'date saknas' }, { status: 400 });
    return Response.json({ date, spel: await spelForDatum(date) }, { headers: { 'Cache-Control': 's-maxage=120, stale-while-revalidate=3600' } });
  } catch (e) {
    return Response.json({ error: 'Kunde inte hämta från ATG: ' + e.message }, { status: 502 });
  }
}
