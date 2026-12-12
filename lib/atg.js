// Läser ATG:s öppna JSON (samma data som atg.se använder). Inofficiellt: formatet kan ändras.
import { horseKey } from './rek';

const BASE = 'https://www.atg.se/services/racinginfo/v1/api';
const SPEL = /^(V\d{1,2}|GS75|DD|LD)$/i;

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'Rekbanken/0.1' }, cache: 'no-store' });
  if (!res.ok) throw new Error(`ATG svarade ${res.status} för ${url}`);
  return res.json();
}

// Gör om ett starts-objekt till en kort resultattext: "1", "4", "struken", "galopp", "disk"
export function resultatText(start) {
  if (!start) return null;
  if (start.scratched) return 'struken';
  const r = start.result || {};
  const place = Number(r.place ?? r.placement);
  if (place > 0) return String(place);
  if (r.disqualified || r.galloped || r.disqualifiedGallop) return r.galloped || r.disqualifiedGallop ? 'galopp' : 'disk';
  const order = Number(r.finishOrder ?? r.order);
  if (order > 0) return String(order);
  return null; // inget resultat än (loppet inte kört)
}

function metod(m) {
  if (!m) return null;
  const x = String(m).toLowerCase();
  if (x.startsWith('auto')) return 'Auto';
  if (x.startsWith('volt')) return 'Volt';
  return String(m);
}

function startsFromRace(race, out) {
  for (const s of race?.starts || []) {
    const name = s?.horse?.name;
    if (!name) continue;
    out.set(horseKey(name), {
      res: resultatText(s),
      start_nr: Number(s.number) || null,
      spar: Number(s.postPosition ?? s.post_position) || null,
      distans: Number(s.distance ?? race?.distance) || null,
      startmetod: metod(race?.startMethod),
      track: race?.track?.name || '',
      race: race?.number
    });
  }
}

// Hämtar alla resultat för ett datum. Returnerar Map(hästnyckel -> { res, track, race })
export async function resultatForDatum(datum, bara = null) {
  const cal = await getJson(`${BASE}/calendar/day/${datum}`);
  const out = new Map();
  const raceIds = new Set();

  // 1) Spelformer (V75, V85, V4, GS75 ...) ger många lopp per anrop
  const gameIds = [];
  for (const [typ, games] of Object.entries(cal?.games || {})) {
    if (!SPEL.test(typ)) continue;
    for (const g of games || []) if (g?.id) gameIds.push(g.id);
  }
  const games = await Promise.allSettled(gameIds.map((id) => getJson(`${BASE}/games/${id}`)));
  for (const g of games) {
    if (g.status !== 'fulfilled') continue;
    for (const race of g.value?.races || []) {
      if (race?.id) raceIds.add(race.id);
      startsFromRace(race, out);
    }
  }

  // 2) Saknas någon häst: hämta övriga svenska lopp den dagen ett och ett
  const saknas = bara ? [...bara].filter((k) => !out.has(k)) : [];
  if (saknas.length) {
    const ovriga = [];
    for (const t of cal?.tracks || []) {
      if (t?.countryCode && t.countryCode !== 'SE') continue;
      for (const r of t?.races || []) if (r?.id && !raceIds.has(r.id)) ovriga.push(r.id);
    }
    for (let i = 0; i < ovriga.length; i += 8) {
      const batch = await Promise.allSettled(ovriga.slice(i, i + 8).map((id) => getJson(`${BASE}/races/${id}`)));
      for (const r of batch) if (r.status === 'fulfilled') startsFromRace(r.value, out);
      if (saknas.every((k) => out.has(k))) break;
    }
  }
  return out;
}
