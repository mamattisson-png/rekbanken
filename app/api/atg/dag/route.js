import { travstarterForDatum, kalenderBanor } from '@/lib/atg';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// GET /api/atg/dag?date=2026-12-12 -> alla svenska travstarter den dagen (för travdatabasen)
export async function GET(req) {
  const date = new URL(req.url).searchParams.get('date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return Response.json({ error: 'date saknas' }, { status: 400 });
  try {
    if (new URL(req.url).searchParams.get('banor')) return Response.json(await kalenderBanor(date));
    return Response.json(await travstarterForDatum(date));
  } catch (e) {
    return Response.json({ error: 'Kunde inte hämta från ATG: ' + e.message }, { status: 502 });
  }
}
