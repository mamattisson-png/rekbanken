import { KALLOR, lasFlode } from '@/lib/tipskallor';
import { hittaHastar } from '@/lib/tipsHastar';
import { hamtaSpel, spelForDatum } from '@/lib/atg';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Källor med arkiv (WordPress-flöden där man kan bläddra bakåt med ?paged=N)
const ARKIV = ['hurbra', 'travpuls', 'travcash', 'travtillsammans', 'veckanstravsport'];

// GET /api/tips/historik?kalla=hurbra&sida=12 -> en sida ur källans arkiv: vilka hästar tipsen nämnde och i vilken roll.
// Texten läses bara här och skickas aldrig vidare.
export async function GET(req) {
  const u = new URL(req.url);
  const k = KALLOR.find((x) => x.id === u.searchParams.get('kalla'));
  const sida = Math.max(1, Number(u.searchParams.get('sida')) || 1);
  if (!k || !ARKIV.includes(k.id)) return Response.json({ fel: 'okänd källa' }, { status: 400 });
  const url = sida > 1 ? `${k.url}${k.url.includes('?') ? '&' : '?'}paged=${sida}` : k.url;
  let xml;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Rekbanken/0.1 (+https://rekbanken.vercel.app)' }, next: { revalidate: 86400 } });
    if (r.status === 404) return Response.json({ rader: [], tips: [], slut: true });
    if (!r.ok) return Response.json({ fel: 'svarade ' + r.status }, { status: 502 });
    xml = await r.text();
  } catch (e) { return Response.json({ fel: e.message }, { status: 502 }); }
  const alla = lasFlode(xml, { ...k, bara: null, max: 100 });
  const tips = lasFlode(xml, { ...k, max: 100 }).filter((t) => t.datum);
  // Startlistorna för de dagar och spelformer som tipsen gäller
  const dagar = [...new Set(tips.map((t) => t.datum))];
  const spel = (await Promise.all(dagar.map((d) => spelForDatum(d, 86400).then((l) => l.map((x) => ({ id: x.id, datum: d, typ: x.typ }))).catch(() => []))) ).flat();
  const behov = [...new Set(tips.flatMap((t) => spel.filter((s) => s.datum === t.datum && (!t.spel || s.typ === t.spel)).map((s) => s.id)))];
  const listor = new Map();
  await Promise.all(behov.map((id) => hamtaSpel(id, 86400).then((g) => listor.set(id, g.lopp.flatMap((l) => l.hastar.map((h) => ({ name: h.name, key: h.key, avd: l.avd, nr: h.nr }))))).catch(() => {})));
  const rader = [];
  for (const t of tips) {
    const hastar = spel.filter((s) => s.datum === t.datum && (!t.spel || s.typ === t.spel)).flatMap((s) => listor.get(s.id) || []);
    const sett = new Set();
    for (const m of hittaHastar(t, hastar)) {
      if (sett.has(m.hast_kort)) continue;
      sett.add(m.hast_kort);
      rader.push({ lank: t.lank, kalla: t.kalla, datum: t.datum, spel: t.spel || null, ...m });
    }
  }
  const aldsta = alla.reduce((m, t) => (t.pub && t.pub < m ? t.pub : m), '9999');
  return Response.json({
    rader, slut: alla.length === 0, aldsta: aldsta === '9999' ? null : aldsta,
    tips: tips.map(({ _text, ...t }) => ({ lank: t.lank, titel: t.titel, kalla: t.kalla, typ: t.typ, spel: t.spel || null, datum: t.datum || null, pub: t.pub || null }))
  }, { headers: { 'Cache-Control': 's-maxage=86400' } });
}
