import { hamtaTips } from '@/lib/tipsHamta';
import { hittaHastar } from '@/lib/tipsHastar';
import { hamtaSpel, spelForDatum } from '@/lib/atg';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// GET /api/tips/hastar -> vilka hästar tipsen nämner (häst, avdelning och roll: spik, skräll, drag, emot eller nämnd).
// Texten i flödena läses bara här och skickas aldrig vidare. Sparas 30 minuter.
export async function GET() {
  const { tips, omgangar } = await hamtaTips();
  const igar = new Date(Date.now() - 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const igarSpel = await spelForDatum(igar, 3600).then((l) => l.map((x) => ({ id: x.id, datum: igar, typ: x.typ }))).catch(() => []);
  const spel = [...igarSpel, ...omgangar.map((o) => ({ id: o.id, datum: o.datum, typ: o.typ }))].filter((x) => x.id);
  const aktuella = tips.filter((t) => t.datum && spel.some((s) => s.datum === t.datum));
  // Startlistorna för de omgångar som tipsen gäller
  const behov = [...new Set(aktuella.flatMap((t) => spel.filter((s) => s.datum === t.datum && (!t.spel || s.typ === t.spel)).map((s) => s.id)))];
  const listor = new Map();
  await Promise.all(behov.map((id) => hamtaSpel(id, 900).then((g) => listor.set(id, g.lopp.flatMap((l) => l.hastar.map((h) => ({ name: h.name, key: h.key, avd: l.avd, nr: h.nr }))))).catch(() => {})));
  const rader = [];
  for (const t of aktuella) {
    const ids = spel.filter((s) => s.datum === t.datum && (!t.spel || s.typ === t.spel)).map((s) => s.id);
    const hastar = ids.flatMap((id) => (listor.get(id) || []).map((h) => ({ ...h, spelId: id })));
    const sett = new Set();
    for (const m of hittaHastar(t, hastar)) {
      if (sett.has(m.hast_kort)) continue;
      sett.add(m.hast_kort);
      rader.push({ lank: t.lank, kalla: t.kalla, datum: t.datum, spel: t.spel || null, ...m });
    }
  }
  return Response.json({ rader, tips: aktuella.length, omgangar: behov.length }, { headers: { 'Cache-Control': 's-maxage=1800, stale-while-revalidate=86400' } });
}
