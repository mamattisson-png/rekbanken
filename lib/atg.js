// ATG anger kön på engelska; visa det på svenska
const KON = { gelding: 'valack', mare: 'sto', stallion: 'hingst', horse: 'hingst', colt: 'hingst', filly: 'sto' };
export const konSv = (k) => (k ? KON[String(k).toLowerCase()] || k : null);
// Läser ATG:s öppna JSON (samma data som atg.se använder). Inofficiellt: formatet kan ändras.
import { horseKey } from './rek';

const BASE = 'https://www.atg.se/services/racinginfo/v1/api';
const SPEL = /^(V\d{1,2}|GS75|DD|LD)$/i;

async function getJson(url, sparaSek = 0) {
  const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'Rekbanken/0.1' }, ...(sparaSek ? { next: { revalidate: sparaSek } } : { cache: 'no-store' }) });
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

// ATG anger odds i hundradelar (452 = 4,52) och spelprocent i hundradelar av procent (2315 = 23,15 %).
const hundradel = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Number.isInteger(n) && n >= 100 ? n / 100 : n;
};

// Vinnarodds (slutodds om loppet är kört) och spelprocent i spelformen
export function oddsFran(s, typ) {
  const p = s?.pools || {};
  const odds = hundradel(s?.result?.finalOdds) ?? hundradel(p.vinnare?.odds) ?? hundradel(p.vinnare?.finalOdds);
  let andel = null;
  const nycklar = typ ? [typ, typ.toUpperCase()] : Object.keys(p).filter((k) => /^(V\d{1,2}|GS75|DD|LD)$/i.test(k));
  for (const k of nycklar) {
    const b = p[k]?.betDistribution;
    if (b != null && Number.isFinite(Number(b))) { andel = Number(b) / 100; break; }
  }
  return { odds, spelprocent: andel };
}

// Stamtavla, rekord och statistik ur ATG:s hästobjekt (fält som saknas hoppas över)
const kr = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) / 100)); // ATG anger pengar i ören
const nm = (p) => (typeof p === 'string' ? p : p?.name || [p?.firstName, p?.lastName].filter(Boolean).join(' ') || null);
function rekordText(r) {
  if (!r) return null;
  if (typeof r === 'string') return r;
  const t = r.time || {};
  if (t.minutes == null && t.seconds == null) return null;
  const tid = `${t.minutes ?? 1}.${String(t.seconds ?? 0).padStart(2, '0')},${t.tenths ?? 0}`;
  const kod = r.startMethod ? (String(r.startMethod).toLowerCase().startsWith('auto') ? 'a' : '') : '';
  const dist = r.distance ? (r.distance >= 2600 ? 'l' : r.distance <= 1640 ? 'k' : '') : '';
  return tid + dist + kod;
}
function stat(x) {
  if (!x) return null;
  const pl = x.placement || {};
  return { starter: x.starts ?? null, ettor: pl['1'] ?? pl.first ?? null, tvaor: pl['2'] ?? null, treor: pl['3'] ?? null, pengar: kr(x.earnings) };
}
export function hastInfo(h) {
  if (!h) return null;
  const ped = h.pedigree || {};
  const st = h.statistics || {};
  const ar = st.years ? Object.keys(st.years).sort().pop() : null;
  const info = {
    v: 2,
    atgId: h.id ?? null, alder: h.age ?? null, kon: konSv(h.sex), farg: h.color ?? null,
    far: nm(ped.father), mor: nm(ped.mother), morfar: nm(ped.grandfather ?? ped.mothersFather),
    rekord: rekordText(h.record), prispengar: h.money != null ? Number(h.money) : kr(st.life?.earnings), // money är kronor, statistiken är ören
    livet: stat(st.life), iar: ar ? { ar, ...stat(st.years[ar]) } : null,
    tranare: nm(h.trainer), uppfodare: nm(h.breeder), agare: nm(h.owner),
    skor: h.shoes ? [h.shoes.front?.hasShoe === false && 'barfota fram', h.shoes.back?.hasShoe === false && 'barfota bak'].filter(Boolean).join(', ') || null : null
  };
  return Object.entries(info).some(([k, v]) => k !== 'v' && v != null && v !== '') ? info : null;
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
      ...oddsFran(s),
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
      if (t?.countryCode && !LANDER.has(t.countryCode)) continue;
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

const namn = (p) => [p?.firstName, p?.lastName].filter(Boolean).join(' ');
const SPEL_ORDNING = ['V75', 'V86', 'V85', 'V65', 'V64', 'GS75', 'V5', 'V4', 'DD', 'LD'];

// Spelformer en viss dag: [{ id, typ, bana, start }]
export async function spelForDatum(datum, sparaSek = 0) {
  const cal = await getJson(`${BASE}/calendar/day/${datum}`, sparaSek);
  const banor = Object.fromEntries((cal?.tracks || []).map((t) => [t.id, t.name]));
  const ut = [];
  for (const [typ, games] of Object.entries(cal?.games || {})) {
    if (!SPEL.test(typ)) continue;
    for (const g of games || []) {
      ut.push({ id: g.id, typ: typ.toUpperCase(), bana: (g.tracks || []).map((t) => banor[t] || '').filter(Boolean).join(' / '), start: g.startTime || null, status: g.status || null });
    }
  }
  ut.sort((a, b) => (SPEL_ORDNING.indexOf(a.typ) + 99) % 99 - (SPEL_ORDNING.indexOf(b.typ) + 99) % 99 || String(a.start).localeCompare(String(b.start)));
  return ut;
}

// Ett spel med alla avdelningar, loppinfo och hästar
export async function hamtaSpel(id, sparaSek = 0) {
  const g = await getJson(`${BASE}/games/${id}`, sparaSek);
  const typ = String(id).split('_')[0].toUpperCase();
  return {
    id, typ,
    lopp: (g?.races || []).map((r, i) => ({
      avd: i + 1,
      titel: `${typ}-${i + 1}`,
      loppNr: r.number,
      bana: r?.track?.name || '',
      namn: r.name || '',
      distans: Number(r.distance) || null,
      startmetod: metod(r.startMethod),
      start: r.startTime || r.scheduledStartTime || null,
      underlag: r?.track?.condition || null,
      klass_max: klassMax(r),
      hastar: flyttaIn(metod(r.startMethod), r?.track?.countryCode, (r.starts || []).map((s) => ({
        nr: Number(s.number),
        name: s?.horse?.name || '',
        key: horseKey(s?.horse?.name || ''),
        spar: Number(s.postPosition) || null,
        distans: Number(s.distance) || null,
        tillagg: Number(s.distance) && Number(r.distance) && Number(s.distance) > Number(r.distance) ? Number(s.distance) - Number(r.distance) : null,
        kusk: namn(s.driver),
        tranare: namn(s?.horse?.trainer),
        skor: sko(s),
        vagn: s?.horse?.sulky?.type?.text || s?.horse?.sulky?.type?.code || null,
        struken: !!s.scratched,
        resultat: resultatText(s),
        ...oddsFran(s, typ),
        info: hastInfo(s.horse)
      })))
    }))
  };
}

// Stryks en häst i främre ledet flyttar hästarna utanför in ett spår var, på samma led. Ingen häst flyttar fram
// från ett bakre led. ATG visar fortfarande det lottade spåret, så det räknas om här.
// Främre ledet: spår 1–8 i autostart och spår 1–5 i voltstart. I volten räknas varje distans för sig, eftersom
// hästar med tillägg står på egna led. Bara svenska lopp: Norge och andra länder har egna regler.
const FRAMRE_LED = { Auto: 8, Volt: 5 };
export function flyttaIn(startmetod, land, hastar, markera = true) {
  const bredd = FRAMRE_LED[startmetod];
  if (!bredd || (land && land !== 'SE')) return hastar;
  const nytt = new Map();
  const grupper = new Map();
  for (const h of hastar) {
    if (h.struken || !h.spar || h.spar > bredd) continue;
    const k = startmetod === 'Volt' ? h.distans || 0 : 0;
    if (!grupper.has(k)) grupper.set(k, []);
    grupper.get(k).push(h);
  }
  for (const g of grupper.values()) g.sort((a, b) => a.spar - b.spar).forEach((h, i) => nytt.set(h, i + 1));
  return hastar.map((h) => (nytt.has(h) && nytt.get(h) !== h.spar ? { ...h, spar: nytt.get(h), ...(markera ? { sparLottat: h.spar } : {}) } : h));
}

// Felsökning: rådata för första hästen i ett spel
export async function rataStart(id) {
  const g = await getJson(`${BASE}/games/${id}`);
  const race = g?.races?.[0] || {};
  const s = race.starts?.[0] || {};
  const { starts: _s, ...loppfalt } = race;
  return { pools: s.pools, result: s.result, nycklar: Object.keys(s), horse: s.horse, lopp: loppfalt,
    starter: (race.starts || []).map((x) => ({ number: x.number, distance: x.distance, postPosition: x.postPosition, result: x.result, scratched: x.scratched, age: x.horse?.age, sex: konSv(x.horse?.sex), money: x.horse?.money })) };
}

// Nästa start för en häst: letar i dagens och de närmaste dagarnas V-spel
export async function nastaStart(key, dagar = 4) {
  // Snabbare: alla dagars kalendrar och varje dags spel hämtas samtidigt, och svaren sparas en minut
  let kord = null; // dagens lopp som redan är kört, visas om ingen senare start finns
  const datumLista = Array.from({ length: dagar }, (_, d) => new Date(Date.now() + d * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }));
  const kalendrar = datumLista.map((datum) => spelForDatum(datum, 300).catch(() => []));
  for (let d = 0; d < dagar; d++) {
    const datum = datumLista[d];
    const spel = await kalendrar[d];
    const spelData = await Promise.all(spel.map((s) => hamtaSpel(s.id, 60).then((g) => ({ s, g })).catch(() => null)));
    const sedda = new Set();
    for (const x of spelData) {
      if (!x) continue;
      const { s, g } = x;
      for (const l of g.lopp) {
        const h = l.hastar.find((y) => y.key === key);
        if (!h || sedda.has(l.loppNr + l.bana)) continue;
        sedda.add(l.loppNr + l.bana);
        const rad = { datum, spel: g.typ, avd: l.titel, bana: l.bana, loppNr: l.loppNr, start: l.start, distans: h.distans || l.distans, startmetod: l.startmetod,
          nr: h.nr, spar: h.spar, tillagg: h.tillagg || null, kusk: h.kusk, tranare: h.tranare, skor: h.skor, vagn: h.vagn, underlag: l.underlag, klass_max: l.klass_max, struken: h.struken, odds: h.odds, spelprocent: h.spelprocent, gameId: s.id, resultat: h.resultat || null };
        if (!h.resultat) return rad;
        if (d === 0 && !kord) kord = rad;
      }
    }
  }
  return kord;
}

// Hästens tidigare starter. Provar ATG:s hästresultat; returnerar [{ datum, bana, plats, res, odds }] nyast först
export async function startHistorik(atgId, antal = 15) {
  const forsok = [`${BASE}/horses/${atgId}/results`, `${BASE}/horses/${atgId}/results?limit=${antal}`];
  let data = null, fel = null;
  for (const url of forsok) {
    try { data = await getJson(url); break; } catch (e) { fel = e; }
  }
  if (!data) throw fel || new Error('ingen historik');
  const lista = Array.isArray(data) ? data : data.records || data.results || data.starts || [];
  return lista.map((r) => {
    const race = r.race || {};
    const st = r.start || r;
    const datum = (race.date || r.date || race.startTime || r.startTime || '').slice(0, 10);
    const res = resultatText({ scratched: st.scratched, result: st.result || r.result || { place: r.place, finishOrder: r.finishOrder, galloped: r.galloped, disqualified: r.disqualified } });
    const plats = res && /^\d+$/.test(res) ? Number(res) : null;
    const kusk = st.driver || r.driver;
    const km = r.kmTime || st.result?.kmTime;
    return {
      datum, res, plats,
      bana: race.track?.name || r.track?.name || r.trackName || '',
      odds: hundradel(st.result?.finalOdds ?? r.odds ?? r.finalOdds ?? st.pools?.vinnare?.odds),
      distans: Number(st.distance ?? race.distance) || null,
      spar: Number(st.postPosition ?? r.postPosition) || null,
      metod: metod(race.startMethod || r.startMethod),
      kusk: kusk ? [kusk.firstName, kusk.lastName].filter(Boolean).join(' ') || kusk.name || null : null,
      km: km && km.seconds != null ? `${km.minutes ?? 1}.${String(km.seconds).padStart(2, '0')},${km.tenths ?? 0}` : null
    };
  }).filter((x) => x.datum && x.res && x.res !== 'struken').sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, antal);
}

export async function radaHistorik(atgId) {
  const res = await fetch(`${BASE}/horses/${atgId}/results`, { headers: { accept: 'application/json' }, cache: 'no-store' });
  const text = await res.text();
  return { status: res.status, borjan: text.slice(0, 3000) };
}

// ---------- Travdatabasen: alla svenska travstarter en viss dag ----------
const tidText = (t) => (t && (t.minutes != null || t.seconds != null) ? `${t.minutes ?? 1}.${String(t.seconds ?? 0).padStart(2, '0')},${t.tenths ?? 0}` : null);
const sko = (s) => {
  const sh = s?.horse?.shoes;
  if (!sh) return null;
  return { fram: sh.front?.hasShoe ?? null, bak: sh.back?.hasShoe ?? null, bytt_fram: !!sh.front?.changed, bytt_bak: !!sh.back?.changed };
};

// Loppets klass ur villkoren, t.ex. "3-åriga och äldre 150.001 - 400.000 kr" -> 400000 (högsta intjänat)
function klassText(race) {
  const t = Array.isArray(race?.terms) ? race.terms[0] : null;
  return t ? String(t).slice(0, 200) : null;
}
function klassMax(race) {
  const t = klassText(race);
  if (!t) return null;
  const tal = [...t.matchAll(/(\d{1,3}(?:[.\s]\d{3})+)\s*kr/g)].map((m) => Number(m[1].replace(/[.\s]/g, '')));
  return tal.length ? tal[tal.length - 1] : null;
}

function starterIRace(race, datum, ctx = {}) {
  const ut = [];
  for (const s of race?.starts || []) {
    const h = s?.horse;
    if (!h?.name) continue;
    const plats = Number(s?.result?.place ?? s?.result?.placement);
    ut.push({
      race_id: String(race.id),
      hast_id: String(h.id ?? horseKey(h.name)),
      datum,
      bana: race?.track?.name || null,
      lopp_nr: Number(race?.number) || null,
      distans: Number(s.distance ?? race?.distance) || null,
      startmetod: metod(race?.startMethod),
      startnr: Number(s.number) || null,
      spar: Number(s.postPosition) || null,
      hast: h.name,
      hast_kort: horseKey(h.name),
      kusk: namn(s.driver) || null,
      kusk_id: Number(s?.driver?.id) > 0 ? String(s.driver.id) : null, // ATG ger 0 för t.ex. danska kuskar
      tranare: namn(h.trainer) || null,
      tranare_id: Number(h?.trainer?.id) > 0 ? String(h.trainer.id) : null,
      struken: !!s.scratched,
      plats: plats > 0 ? plats : null,
      res: resultatText(s),
      odds: oddsFran(s).odds,
      km_tid: tidText(s?.result?.kmTime),
      skor: sko(s),
      vagn: h?.sulky?.type?.text || h?.sulky?.type?.code || null,
      far: h?.pedigree?.father?.name || null,
      morfar: h?.pedigree?.grandfather?.name || h?.pedigree?.mothersFather?.name || null,
      land: race?.track?.countryCode || null,
      galopp: !!s?.result?.galloped,
      prispengar: Number(s?.result?.prizeMoney) || null,
      tillagg: Number(s.distance) && Number(race?.distance) ? Number(s.distance) - Number(race.distance) : null,
      alder: Number(h?.age) || null,
      kon: konSv(h?.sex),
      klass: klassText(race),
      klass_max: klassMax(race),
      underlag: race?.track?.condition || null,
      spel: ctx.spel || null,
      avd: ctx.avd || null,
      spelprocent: spelprocentI(s, ctx.spel)
    });
  }
  // Spåret hästen faktiskt startade från, efter strykningar (sparas utan markering i travdatabasen)
  return flyttaIn(metod(race?.startMethod), race?.track?.countryCode, ut, false);
}

function spelprocentI(s, spel) {
  if (!spel) return null;
  const p = s?.pools?.[spel] || s?.pools?.[spel.toUpperCase()] || s?.pools?.[spel.toLowerCase()];
  return p?.betDistribution != null ? p.betDistribution / 100 : null;
}

// Felsökning: banorna i ATG:s kalender en dag
export async function kalenderBanor(datum) {
  const cal = await getJson(`${BASE}/calendar/day/${datum}`);
  return (cal?.tracks || []).map((t) => ({ id: t.id, namn: t.name, land: t.countryCode, sport: t.sport, lopp: (t.races || []).length, loppSport: [...new Set((t.races || []).map((r) => r.sport))] }));
}

// Länder vars travlopp sparas: Sverige och de banor svenska hästar oftast tävlar på utomlands
const LANDER = new Set(['SE', 'NO', 'FI', 'DK', 'FR']);
// Större spel först, så att ett lopp som ingår i flera spel får avdelning och spelprocent från det största
const SPELORDNING = ['V75', 'V86', 'V85', 'GS75', 'V65', 'V64', 'V5', 'V4', 'V3', 'DD', 'LD'];

// Alla svenska travlopp en dag. Spelformerna ger många lopp per anrop, resten hämtas lopp för lopp.
export async function travstarterForDatum(datum) {
  const cal = await getJson(`${BASE}/calendar/day/${datum}`);
  const svenska = new Set(), svenskaBanor = new Set();
  for (const t of cal?.tracks || []) {
    if (t?.countryCode && !LANDER.has(t.countryCode)) continue;
    if (t?.sport && t.sport !== 'trot') continue;
    svenskaBanor.add(String(t.id));
    for (const r of t?.races || []) if (r?.id && (!r.sport || r.sport === 'trot')) svenska.add(String(r.id));
  }
  const starter = [], klara = new Set();
  const gameIds = [];
  for (const [typ, games] of Object.entries(cal?.games || {})) {
    if (!SPEL.test(typ)) continue;
    for (const g of games || []) if (g?.id) gameIds.push(g.id);
  }
  const prio = (id) => { const i = SPELORDNING.indexOf(String(id).split('_')[0].toUpperCase()); return i < 0 ? 99 : i; };
  gameIds.sort((a, b) => prio(a) - prio(b));
  const games = await Promise.allSettled(gameIds.map((id) => getJson(`${BASE}/games/${id}`)));
  games.forEach((g, gi) => {
    if (g.status !== 'fulfilled') return;
    const spel = String(gameIds[gi]).split('_')[0];
    (g.value?.races || []).forEach((race, ri) => {
      const id = String(race?.id);
      if (klara.has(id) || !(svenska.has(id) || svenskaBanor.has(String(race?.track?.id)))) return;
      klara.add(id); starter.push(...starterIRace(race, datum, { spel, avd: ri + 1 }));
    });
  });
  const ovriga = [...svenska].filter((id) => !klara.has(id));
  let fel = 0;
  for (let i = 0; i < ovriga.length; i += 6) {
    const batch = await Promise.allSettled(ovriga.slice(i, i + 6).map((id) => getJson(`${BASE}/races/${id}`)));
    for (const r of batch) {
      if (r.status !== 'fulfilled') { fel++; continue; }
      klara.add(String(r.value?.id)); starter.push(...starterIRace(r.value, datum));
    }
  }
  return { datum, lopp: klara.size, saknade: [...svenska].filter((id) => !klara.has(id)).length, fel, starter };
}

// Tillfällig kontroll: vilka fält i ett spels lopp och starter som handlar om omstart, startförsök eller tyvstart.
export async function faltOmstart(id) {
  const g = await getJson(`${BASE}/games/${id}`);
  const hittat = {}, loppNycklar = new Set(), startNycklar = new Set(), resultatNycklar = new Set();
  const gaIgenom = (o, vag) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      const p = vag ? vag + '.' + k : k;
      if (/restart|omstart|false.?start|recall|attempt|tyvstart|startstatus|interrupt|startinfo/i.test(k)) (hittat[p.replace(/\.\d+\./g, '.*.')] ||= []).length < 5 && hittat[p.replace(/\.\d+\./g, '.*.')].push(v);
      if (typeof v === 'object') gaIgenom(v, p);
    }
  };
  for (const r of g?.races || []) {
    Object.keys(r).forEach((k) => loppNycklar.add(k));
    for (const st of r.starts || []) { Object.keys(st).forEach((k) => startNycklar.add(k)); Object.keys(st.result || {}).forEach((k) => resultatNycklar.add(k)); }
    gaIgenom(r, 'race');
  }
  return { tider: (g?.races || []).map((r) => ({ nr: r.number, planerad: r.scheduledStartTime, faktisk: r.startTime, status: r.status, resultat: r.result ? Object.keys(r.result) : null })), hittat, loppNycklar: [...loppNycklar], startNycklar: [...startNycklar], resultatNycklar: [...resultatNycklar], status: (g?.races || []).map((r) => r.status) };
}
