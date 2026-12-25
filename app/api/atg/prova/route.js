// Felsökning: läser en sökväg i ATG:s öppna racinginfo-API och visar början av svaret.
// GET /api/atg/prova?p=races/2026-12-26_5_1/start/1
export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
const BASE = 'https://www.atg.se/services/racinginfo/v1/api/';
export async function GET(req) {
  const p = new URL(req.url).searchParams.get('p') || '';
  if (!/^[\w\-./?=&]+$/.test(p) || p.includes('..')) return Response.json({ error: 'ogiltig sökväg' }, { status: 400 });
  const r = await fetch(BASE + p, { headers: { accept: 'application/json' }, cache: 'no-store' });
  const t = await r.text();
  return Response.json({ status: r.status, langd: t.length, text: t.slice(0, 6000) });
}
