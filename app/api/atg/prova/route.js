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
  let traffar = [], nycklar = null;
  try {
    const j = JSON.parse(t);
    nycklar = Object.keys(j);
    const gaa = (o, vag) => {
      if (!o || typeof o !== 'object' || traffar.length > 40) return;
      for (const [k, v] of Object.entries(o)) {
        const ny = vag + '.' + k;
        if (/comment|tips|kommentar|analys|expert/i.test(k)) traffar.push({ vag: ny, varde: JSON.stringify(v).slice(0, 400) });
        gaa(v, ny);
      }
    };
    gaa(j, '');
    if (j.horse) nycklar = { topp: nycklar, horse: Object.keys(j.horse) };
  } catch {}
  return Response.json({ status: r.status, langd: t.length, nycklar, traffar, text: t.slice(0, 1500) });
}
