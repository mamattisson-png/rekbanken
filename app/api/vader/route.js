import { banKoordinat } from '@/lib/banor';

export const dynamic = 'force-dynamic';

// GET /api/vader?bana=Solvalla&datum=2026-12-26
// Väder timme för timme för banans ort, dagen före och den dagen (för regn senaste dygnet).
// Källa: Open-Meteo (gratis, ingen nyckel). Gamla dagar hämtas från deras arkiv.
const plus = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const datum = q.get('datum');
  const kord = banKoordinat(q.get('bana'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datum || '')) return Response.json({ error: 'datum saknas' }, { status: 400 });
  if (!kord) return Response.json({ timmar: [] });
  const idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const dagar = (new Date(datum) - new Date(idag)) / 864e5;
  if (dagar > 15) return Response.json({ timmar: [], forTidigt: true });
  const bas = dagar < -80 ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
  const url = `${bas}?latitude=${kord[0]}&longitude=${kord[1]}&hourly=temperature_2m,precipitation,wind_speed_10m,weather_code`
    + `&wind_speed_unit=ms&timezone=Europe%2FStockholm&start_date=${plus(datum, -1)}&end_date=${datum}`;
  try {
    const r = await fetch(url, { next: { revalidate: dagar < 0 ? 86400 : 1800 } });
    if (!r.ok) return Response.json({ error: 'Vädret gick inte att hämta' }, { status: 502 });
    const d = await r.json(), h = d.hourly || {};
    const timmar = (h.time || []).map((t, i) => ({ t, temp: h.temperature_2m[i], regn: h.precipitation[i], vind: h.wind_speed_10m[i], kod: h.weather_code[i] }));
    return Response.json({ timmar, prognos: dagar >= 0 });
  } catch (e) {
    return Response.json({ error: 'Vädret gick inte att hämta' }, { status: 502 });
  }
}
