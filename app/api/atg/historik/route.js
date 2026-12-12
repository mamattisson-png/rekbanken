import { startHistorik, radaHistorik } from '@/lib/atg';

export const preferredRegion = 'arn1';

// GET /api/atg/historik?id=<ATG:s häst-id>  (&raw=1 för felsökning)
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const id = q.get('id');
  if (!id) return Response.json({ error: 'id saknas' }, { status: 400 });
  try {
    if (q.get('raw')) return Response.json(await radaHistorik(id));
    return Response.json({ starter: await startHistorik(id) }, { headers: { 'Cache-Control': 's-maxage=1800' } });
  } catch (e) {
    return Response.json({ starter: null, error: e.message });
  }
}
