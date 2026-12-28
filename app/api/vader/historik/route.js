import { banKoordinat } from '@/lib/banor';

export const dynamic = 'force-dynamic';

// GET /api/vader/historik?bana=Solvalla&fran=2024-12-28&till=2026-12-27
// Dagsväder för banans ort över en hel period: regn, snö, medel- och lägsta temperatur, högsta vind.
// Används av exporten med testdata, så att analysen kan pröva om vädret säger något som oddset missar.
// Källa: Open-Meteo (gratis). Arkivet för äldre dagar, prognostjänstens historik för de senaste dagarna.
const plus = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const VAR = 'precipitation_sum,snowfall_sum,temperature_2m_mean,temperature_2m_min,wind_speed_10m_max';

async function hamta(bas, kord, fran, till) {
  const url = `${bas}?latitude=${kord[0]}&longitude=${kord[1]}&daily=${VAR}&wind_speed_unit=ms&timezone=Europe%2FStockholm&start_date=${fran}&end_date=${till}`;
  const r = await fetch(url, { next: { revalidate: 86400 } });
  if (!r.ok) return {};
  const d = (await r.json()).daily || {}, ut = {};
  (d.time || []).forEach((t, i) => {
    if (d.precipitation_sum[i] == null && d.temperature_2m_mean[i] == null) return;
    ut[t] = { regn: d.precipitation_sum[i], sno: d.snowfall_sum[i], temp: d.temperature_2m_mean[i], tmin: d.temperature_2m_min[i], vind: d.wind_speed_10m_max[i] };
  });
  return ut;
}

export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const kord = banKoordinat(q.get('bana'));
  let fran = q.get('fran'), till = q.get('till');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fran || '') || !/^\d{4}-\d{2}-\d{2}$/.test(till || '')) return Response.json({ error: 'fran och till behövs' }, { status: 400 });
  if (!kord) return Response.json({ dagar: {} });
  fran = plus(fran, -1); // dagen före, för regn på banan dygnet innan
  const idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const grans = plus(idag, -7);
  try {
    const delar = [];
    if (fran <= grans) delar.push(hamta('https://archive-api.open-meteo.com/v1/archive', kord, fran, till < grans ? till : grans));
    if (till > grans) delar.push(hamta('https://api.open-meteo.com/v1/forecast', kord, fran > grans ? fran : plus(grans, 1), till));
    const dagar = Object.assign({}, ...(await Promise.all(delar)));
    return Response.json({ dagar });
  } catch (e) {
    return Response.json({ error: 'Vädret gick inte att hämta' }, { status: 502 });
  }
}
