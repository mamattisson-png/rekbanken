// GET /api/swish-qr → Swish officiella QR-kod (SVG) för bidrag till Rekbanken.
// Skapas av Swish egen QR-tjänst så att formatet alltid är rätt. Numret är fast, bara meddelande och belopp kan ändras.
export const revalidate = 604800;

export async function GET() {
  try {
    const r = await fetch('https://mpc.getswish.net/qrg-swish/api/v1/prefilled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format: 'svg', size: 300, transparent: true,
        payee: { value: '0739229241', editable: false },
        message: { value: 'Rekbanken', editable: true },
        amount: { value: 50, editable: true }
      }),
      next: { revalidate: 604800 }
    });
    if (!r.ok) return new Response('Swish svarade ' + r.status, { status: 502 });
    return new Response(await r.text(), { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800' } });
  } catch {
    return new Response('Swish gick inte att nå', { status: 502 });
  }
}
