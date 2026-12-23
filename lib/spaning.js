// Spaningar: mönster i travdatabasen. Allt räknas i webbläsaren från startlistor och tidigare starter.
import { supabase } from './supabase';
import { horseKey, bokstav } from './rek';

const iso = (d) => d.toLocaleDateString('sv-SE');
const plusDagar = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

// ---- Villkor som går att välja ----
// typ: 'tal' (op >= eller <=, värde tal), 'ja' (sant/falskt), 'val' (ett av alternativen), 'text'
export const FALT = {
  segrarIRad: { namn: 'Segrar i rad', grupp: 'Form', typ: 'tal', standard: 2 },
  topp3IRad: { namn: 'Topp 3 i rad', grupp: 'Form', typ: 'tal', standard: 3 },
  vinsterSenaste5: { namn: 'Segrar senaste 5', grupp: 'Form', typ: 'tal', standard: 2 },
  dagarSedan: { namn: 'Dagar sedan förra start', grupp: 'Form', typ: 'tal', standard: 60, op: '>=' },
  galoppSenast3: { namn: 'Galopp i någon av de 3 senaste', grupp: 'Form', typ: 'ja' },
  vannFranTillagg: { namn: 'Vann senast från tillägg', grupp: 'Form', typ: 'ja' },
  bana: { namn: 'Bana', grupp: 'Nästa start', typ: 'text', standard: '' },
  distKlass: { namn: 'Distans', grupp: 'Nästa start', typ: 'val', alt: ['kort', 'medel', 'lång'], standard: 'lång' },
  startmetod: { namn: 'Startsätt', grupp: 'Nästa start', typ: 'val', alt: ['Auto', 'Volt'], standard: 'Auto' },
  spar: { namn: 'Spår', grupp: 'Nästa start', typ: 'tal', standard: 3, op: '<=' },
  tillagg: { namn: 'Startar med tillägg', grupp: 'Nästa start', typ: 'ja' },
  alder: { namn: 'Ålder', grupp: 'Nästa start', typ: 'tal', standard: 4, op: '<=' },
  nyKusk: { namn: 'Ny kusk', grupp: 'Byten', typ: 'ja' },
  nyTranare: { namn: 'Ny tränare', grupp: 'Byten', typ: 'ja' },
  skobyte: { namn: 'Skobyte', grupp: 'Byten', typ: 'ja' },
  barfotaForsta: { namn: 'Barfota runt om, inte förra gången', grupp: 'Byten', typ: 'ja' },
  distansbyte: { namn: 'Distansbyte (200 m eller mer)', grupp: 'Byten', typ: 'ja' },
  startsattsbyte: { namn: 'Byte av startsätt', grupp: 'Byten', typ: 'ja' },
  nerIKlass: { namn: 'Ner i klass', grupp: 'Byten', typ: 'ja' },
  fransUtland: { namn: 'Förra starten utomlands', grupp: 'Byten', typ: 'ja' },
  minRek: { namn: 'Min rek', grupp: 'Mina rekar', typ: 'val', alt: ['A', 'B', 'C'], standard: 'A' },
  ord: { namn: 'Ord i min kommentar', grupp: 'Mina rekar', typ: 'text', standard: 'satt fast' },
  harRek: { namn: 'Har en rek från mig', grupp: 'Mina rekar', typ: 'ja' }
};

export const FARDIGA = [
  { id: 'f:raka', namn: '3 raka segrar', text: 'Hästar som vunnit sina tre senaste lopp och startar inom 7 dagar.', villkor: [{ f: 'segrarIRad', op: '>=', v: 3 }] },
  { id: 'f:nykusk', namn: 'Vinnare med ny kusk', text: 'Vann senast och har en annan kusk nu.', villkor: [{ f: 'segrarIRad', op: '>=', v: 1 }, { f: 'nyKusk' }] },
  { id: 'f:skor', namn: 'Vinnare som byter skor', text: 'Vann senast och går med andra skor nu.', villkor: [{ f: 'segrarIRad', op: '>=', v: 1 }, { f: 'skobyte' }] },
  { id: 'f:distans', namn: 'Vinnare med ny distans', text: 'Vann senast och går minst 200 m längre eller kortare nu.', villkor: [{ f: 'segrarIRad', op: '>=', v: 1 }, { f: 'distansbyte' }] },
  { id: 'f:barfota', namn: 'Barfota första gången', text: 'Barfota runt om, men inte i förra starten.', villkor: [{ f: 'barfotaForsta' }] },
  { id: 'f:klass', namn: 'Ner i klass efter bra lopp', text: 'Kom topp 3 senast och möter lättare motstånd nu (lägre klass).', villkor: [{ f: 'topp3IRad', op: '>=', v: 1 }, { f: 'nerIKlass' }] },
  { id: 'f:tillagg', namn: 'Vann senast från tillägg', text: 'Vann sin senaste start trots längre distans än de andra.', villkor: [{ f: 'vannFranTillagg' }] },
  { id: 'f:fast', namn: 'Mina "satt fast" som startar', text: 'Hästar du skrivit "satt fast" om som startar inom 7 dagar.', villkor: [{ f: 'ord', v: 'satt fast' }] }
];

const skoText = (s) => {
  if (!s || (s.fram == null && s.bak == null)) return null;
  if (s.fram === false && s.bak === false) return 'barfota runt om';
  if (s.fram === false) return 'barfota fram';
  if (s.bak === false) return 'barfota bak';
  return 'skor runt om';
};
const distKlass = (d) => (!d ? null : d <= 1700 ? 'kort' : d >= 2500 ? 'lång' : 'medel');

// Fakta om en kommande start, jämfört med hästens tidigare starter (nyast först) och dina rekar
export function fakta(s, hist, rekar) {
  const f0 = hist[0];
  const ledande = (fn) => { let n = 0; for (const h of hist) { if (fn(h)) n++; else break; } return n; };
  const sk = skoText(s.skor), sk0 = skoText(f0?.skor);
  const byten = [];
  const nyKusk = !!(f0?.kusk && s.kusk && f0.kusk !== s.kusk);
  if (nyKusk) byten.push(['Kusk', `${f0.kusk} → ${s.kusk}`]);
  const nyTranare = !!(f0?.tranare && s.tranare && f0.tranare !== s.tranare);
  if (nyTranare) byten.push(['Tränare', `${f0.tranare} → ${s.tranare}`]);
  const skobyte = !!(sk && sk0 && sk !== sk0);
  if (skobyte) byten.push(['Skor', `${sk} (förut ${sk0})`]);
  const distansbyte = !!(f0?.distans && s.distans && Math.abs(s.distans - f0.distans) >= 200);
  if (distansbyte) byten.push(['Distans', `${f0.distans} → ${s.distans} m`]);
  const startsattsbyte = !!(f0?.startmetod && s.startmetod && f0.startmetod !== s.startmetod);
  if (startsattsbyte) byten.push(['Startsätt', `${f0.startmetod} → ${s.startmetod}`]);
  const nerIKlass = !!(s.klass_max && f0?.klass_max && s.klass_max < f0.klass_max);
  if (nerIKlass) byten.push(['Klass', `ner från ${Number(f0.klass_max).toLocaleString('sv-SE')} kr till ${Number(s.klass_max).toLocaleString('sv-SE')} kr`]);
  const fransUtland = !!(f0?.land && f0.land !== 'SE');
  if (fransUtland) byten.push(['Förra start', `${f0.bana} (${f0.land})`]);
  const minaRekar = rekar || [];
  return {
    segrarIRad: ledande((h) => h.plats === 1),
    topp3IRad: ledande((h) => h.plats && h.plats <= 3),
    vinsterSenaste5: hist.slice(0, 5).filter((h) => h.plats === 1).length,
    dagarSedan: f0 ? Math.round((new Date(s.datum) - new Date(f0.datum)) / 864e5) : null,
    bana: s.bana || '', distKlass: distKlass(s.distans), startmetod: s.startmetod, spar: s.spar,
    nyKusk, nyTranare, skobyte, distansbyte, startsattsbyte, nerIKlass, fransUtland,
    galoppSenast3: hist.slice(0, 3).some((h) => h.galopp || h.res === 'galopp'),
    vannFranTillagg: !!(f0 && f0.plats === 1 && f0.tillagg > 0),
    tillagg: !!(s.tillagg > 0), alder: s.alder ?? null,
    barfotaForsta: sk === 'barfota runt om' && sk0 && sk0 !== 'barfota runt om',
    minRek: minaRekar[0] ? bokstav(minaRekar[0].rating) : null,
    kommentarer: minaRekar.map((r) => (r.comment || '').toLowerCase()),
    harRek: minaRekar.length > 0,
    byten
  };
}

export function matchar(villkor, fk) {
  return (villkor || []).every((c) => {
    const d = FALT[c.f]; if (!d) return true;
    const x = fk[c.f];
    if (d.typ === 'ja') return !!x;
    if (c.f === 'ord') return fk.kommentarer.some((k) => k.includes(String(c.v || '').toLowerCase()));
    if (d.typ === 'tal') { if (x == null) return false; return (c.op || d.op || '>=') === '<=' ? x <= Number(c.v) : x >= Number(c.v); }
    if (d.typ === 'text') return String(x || '').toLowerCase().includes(String(c.v || '').toLowerCase());
    if (d.typ === 'val') return x === c.v;
    return true;
  });
}

export function villkorText(c) {
  const d = FALT[c.f]; if (!d) return '';
  if (d.typ === 'ja') return d.namn;
  if (d.typ === 'tal') return `${d.namn} ${(c.op || d.op || '>=') === '<=' ? '≤' : '≥'} ${c.v}`;
  if (c.f === 'ord') return `${d.namn} innehåller "${c.v}"`;
  return `${d.namn} = ${c.v}`;
}

// ---- Data ----
let cache = null;
// Kommande starter (idag och 7 dagar framåt) med historik och dina rekar
export async function underlag({ fran = iso(new Date()), till = plusDagar(7), bara = null } = {}) {
  const nyckel = fran + till + (bara ? bara.join(',') : '');
  if (cache && cache.nyckel === nyckel && Date.now() - cache.tid < 10 * 60e3) return cache.data;
  const kommande = [];
  for (let from = 0; from < 20000; from += 1000) {
    let q = supabase.from('trav_starter').select('*')
      .gte('datum', fran).lte('datum', till).eq('struken', false).order('datum').order('race_id').order('hast_id').range(from, from + 999);
    if (bara) q = q.in('hast_kort', bara);
    const { data, error } = await q;
    if (error) throw error;
    kommande.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const kort = [...new Set(kommande.map((s) => s.hast_kort))];
  const hist = new Map();
  for (let i = 0; i < kort.length; i += 30) {
    const { data } = await supabase.from('trav_starter').select('*')
      .in('hast_kort', kort.slice(i, i + 30)).lt('datum', fran).eq('struken', false).order('datum', { ascending: false }).limit(1000);
    for (const r of data || []) { const l = hist.get(r.hast_kort) || []; if (l.length < 10) l.push(r); hist.set(r.hast_kort, l); }
  }
  const { data: reks } = await supabase.from('reks').select('horse, rating, comment, race_date').is('forfattare', null).order('race_date', { ascending: false, nullsFirst: false }).limit(10000);
  const rekar = new Map();
  for (const r of reks || []) { const k = horseKey(r.horse); const l = rekar.get(k) || []; l.push(r); rekar.set(k, l); }
  // Bara nästa start per häst
  const forsta = new Map();
  for (const s of kommande) if (!forsta.has(s.hast_kort)) forsta.set(s.hast_kort, s);
  const rader = [...forsta.values()].map((s) => {
    const h = hist.get(s.hast_kort) || [];
    return { s, hist: h, fk: fakta(s, h, rekar.get(s.hast_kort)) };
  });
  const data = { rader, kommande: rader.length };
  cache = { nyckel, tid: Date.now(), data };
  return data;
}

export const sok = (rader, villkor) => rader.filter((r) => matchar(villkor, r.fk));

// ---- Sparade spaningar ----
export async function minaSpaningar() {
  const { data, error } = await supabase.from('spaningar').select('id, namn, villkor, pa_omgang, skapad').order('skapad');
  if (error) return { saknasTabell: true, lista: [] };
  return { lista: data || [] };
}
export async function sparaSpaning(sp) {
  const { data: s } = await supabase.auth.getSession();
  return supabase.from('spaningar').upsert({ user_id: s.session.user.id, ...sp }, { onConflict: 'user_id,id' });
}
export async function taBortSpaning(id) { return supabase.from('spaningar').delete().eq('id', id); }

// Spaningar som ska märkas på Omgång, med sina villkor
export async function marktaSpaningar() {
  const { lista } = await minaSpaningar();
  return lista.filter((x) => x.pa_omgang).map((x) => {
    const f = FARDIGA.find((y) => y.id === x.id);
    return { id: x.id, namn: f ? f.namn : x.namn, villkor: f ? f.villkor : x.villkor || [] };
  }).filter((x) => x.villkor.length);
}
