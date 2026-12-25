import { KALLOR, lasFlode } from '@/lib/tipskallor';

export const dynamic = 'force-dynamic';

// GET /api/tips -> länkar till gratis tips från öppna RSS-flöden, nyast först. Sparas 15 minuter.
export async function GET() {
  const svar = await Promise.all(KALLOR.map(async (k) => {
    try {
      const r = await fetch(k.url, { headers: { 'user-agent': 'Rekbanken/0.1 (+https://rekbanken.vercel.app)' }, next: { revalidate: 900 } });
      if (!r.ok) return { kalla: k.namn, fel: `svarade ${r.status}`, tips: [] };
      return { kalla: k.namn, tips: lasFlode(await r.text(), k) };
    } catch (e) { return { kalla: k.namn, fel: 'gick inte att nå', tips: [] }; }
  }));
  const tips = svar.flatMap((x) => x.tips).sort((a, b) => String(b.pub).localeCompare(String(a.pub)));
  return Response.json({ tips, kallor: svar.map((x) => ({ namn: x.kalla, antal: x.tips.length, fel: x.fel || null })) }, { headers: { 'Cache-Control': 's-maxage=900' } });
}
