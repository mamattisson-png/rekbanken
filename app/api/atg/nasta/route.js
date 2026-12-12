import { nastaStart } from '@/lib/atg';

export const preferredRegion = 'arn1';
export const maxDuration = 30;

// GET /api/atg/nasta?key=kvallsbrisas -> hästens nästa start de närmaste dagarna, eller null
export async function GET(req) {
  const key = new URL(req.url).searchParams.get('key') || '';
  if (!key) return Response.json({ error: 'key saknas' }, { status: 400 });
  try {
    return Response.json({ nasta: await nastaStart(key) }, { headers: { 'Cache-Control': 's-maxage=300' } });
  } catch (e) {
    return Response.json({ nasta: null, error: e.message });
  }
}
