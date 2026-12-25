import { banKoordinat } from '@/lib/banor';

export const dynamic = 'force-dynamic';

// GET /api/vader/dagar?d=Solvalla|2026-11-02,Åby|2026-10-14
// Vädret för hela dagen på banans ort: regn i mm och medeltemperatur. Används för att se hur hästen
// har gått i regn och kyla. Ett anrop per bana och källa (Open-Meteo, gratis).
export async function GET(req) {
  const par = (new URL(req.url).searchParams.get('d') || '').split(',').map((x) => x.split('|')).filter((x) => x.length === 2 && /^\d{4}-\d{2}-\d{2}$/.test(x[1])).slice(0, 120);
  const idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const grupper = new Map();
  for (const [bana, datum] of par) {
    const kord = banKoordinat(bana);
    if (!kord) continue;
    const gammal = (new Date(idag) - new Date(datum)) / 864e5 > 80;
    const k = bana + (gammal ? '|a' : '|f');
    const g = grupper.get(k) || { bana, kord, gammal, datum: [] };
    g.datum.push(datum); grupper.set(k, g);
  }
  const ut = {};
  await Promise.all([...grupper.values()].map(async (g) => {
    const sorterade = g.datum.sort();
    const bas = g.gammal ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
    const url = `${bas}?latitude=${g.kord[0]}&longitude=${g.kord[1]}&daily=precipitation_sum,temperature_2m_mean&timezone=Europe%2FStockholm`
      + `&start_date=${sorterade[0]}&end_date=${sorterade[sorterade.length - 1]}`;
    try {
      const r = await fetch(url, { next: { revalidate: 86400 } });
      if (!r.ok) return;
      const d = (await r.json()).daily || {};
      const vill = new Set(sorterade);
      (d.time || []).forEach((t, i) => { if (vill.has(t)) ut[`${g.bana}|${t}`] = { regn: d.precipitation_sum[i], temp: d.temperature_2m_mean[i] }; });
    } catch {}
  }));
  return Response.json({ dagar: ut });
}
