import { hamtaTips } from '@/lib/tipsHamta';

export const preferredRegion = 'arn1';
export const dynamic = 'force-dynamic';

// GET /api/tips -> länkar till gratis tips från öppna RSS-flöden, nyast först. Sparas 15 minuter.
// Texten i flödena skickas aldrig till webbläsaren, bara rubrik, källa, länk och datum.
export async function GET() {
  const { tips, omgangar, svar } = await hamtaTips();
  return Response.json({
    tips: tips.map(({ _text, ...t }) => t),
    omgangar: omgangar.map(({ id, ...o }) => o),
    kallor: svar.map((x) => ({ namn: x.kalla, antal: x.tips.length, fel: x.fel || null, ...(x.url ? { url: x.url } : {}) }))
  }, { headers: { 'Cache-Control': 's-maxage=900' } });
}
