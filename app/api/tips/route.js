import { KALLOR, lasFlode } from '@/lib/tipskallor';

export const dynamic = 'force-dynamic';

// GET /api/tips -> länkar till gratis tips från öppna RSS-flöden, nyast först. Sparas 15 minuter.
export async function GET() {
  const hamta = async (url) => {
    const r = await fetch(url, { headers: { 'user-agent': 'Rekbanken/0.1 (+https://rekbanken.vercel.app)' }, next: { revalidate: 900 } });
    if (!r.ok) throw new Error(`svarade ${r.status}`);
    return r.text();
  };
  const svar = await Promise.all(KALLOR.map(async (k) => {
    const urls = Array.from({ length: k.sidor || 1 }, (_, i) => (i ? `${k.url}${k.url.includes('?') ? '&' : '?'}paged=${i + 1}` : k.url));
    const sidor = await Promise.all(urls.map((u) => hamta(u).then((t) => ({ t })).catch((e) => ({ fel: e.message }))));
    if (sidor[0].fel) return { kalla: k.namn, fel: sidor[0].fel, tips: [] };
    const sett = new Set();
    const tips = sidor.filter((x) => x.t).flatMap((x) => lasFlode(x.t, k)).filter((x) => !sett.has(x.lank) && sett.add(x.lank));
    return { kalla: k.namn, tips };
  }));
  const tips = svar.flatMap((x) => x.tips).sort((a, b) => String(b.pub).localeCompare(String(a.pub)));
  return Response.json({ tips, kallor: svar.map((x) => ({ namn: x.kalla, antal: x.tips.length, fel: x.fel || null })) }, { headers: { 'Cache-Control': 's-maxage=900' } });
}
