// Sök i travdatabasen: hästar, kuskar och tränare
import { supabase } from './supabase';

// ATG ger id 0 för kuskar och tränare som saknar eget id (t.ex. danska), då gäller namnet
export const giltigtId = (id) => (id && String(id) !== '0' ? String(id) : null);
const rensa = (s) => s.trim().replace(/[%,()*]/g, ' ').replace(/\s+/g, ' ');

// Hittar namn som matchar. Ger [{ typ, id, namn, senast, bana }] (högst `max` per typ)
export async function sokNamn(q, typer = ['hast', 'kusk', 'tranare'], max = 8) {
  const s = rensa(q);
  if (s.length < 2) return [];
  const falt = { hast: ['hast_kort', 'hast'], kusk: ['kusk_id', 'kusk'], tranare: ['tranare_id', 'tranare'] };
  const svar = await Promise.all(typer.map(async (typ) => {
    const [idF, namnF] = falt[typ];
    const { data, error } = await supabase.from('trav_starter').select(`${idF}, ${namnF}, datum, bana`)
      .ilike(namnF, `%${s}%`).order('datum', { ascending: false }).limit(400);
    if (error) throw error;
    const sett = new Map();
    for (const r of data || []) {
      const id = giltigtId(r[idF]) || r[namnF];
      if (!id || sett.has(id)) continue;
      sett.set(id, { typ, id, namn: r[namnF], senast: r.datum, bana: r.bana });
    }
    // Namn som börjar med söktexten först
    const lag = s.toLowerCase();
    return [...sett.values()].sort((a, b) => (b.namn.toLowerCase().startsWith(lag) - a.namn.toLowerCase().startsWith(lag)) || a.namn.localeCompare(b.namn, 'sv')).slice(0, max);
  }));
  return svar.flat();
}

// Antal starter, segrar och topp 3 för en träff (senaste 365 dagarna)
export async function siffror(t) {
  const kol = kolumnFor(t.typ, t.id);
  const bas = () => supabase.from('trav_starter').select('race_id', { count: 'exact', head: true }).eq(kol, t.id).eq('struken', false);
  const [a, v, p] = await Promise.all([bas(), bas().eq('plats', 1), bas().lte('plats', 3)]);
  return { starter: a.count || 0, segrar: v.count || 0, topp3: p.count || 0 };
}

export async function senasteStarter(t, antal = 10) {
  const kol = kolumnFor(t.typ, t.id);
  const { data } = await supabase.from('trav_starter').select('datum, bana, lopp_nr, hast, kusk, tranare, res, odds, struken')
    .eq(kol, t.id).order('datum', { ascending: false }).limit(antal);
  return data || [];
}

export async function databasFinns() {
  const { error, count } = await supabase.from('trav_dagar').select('datum', { count: 'exact', head: true });
  return error ? null : count || 0;
}

// Kolumnen att filtrera på för en kusk eller tränare: id om det finns, annars namnet
export function kolumnFor(typ, id) {
  const numeriskt = /^\d+$/.test(String(id)) && String(id) !== '0';
  if (typ === 'hast') return 'hast_kort';
  return typ === 'kusk' ? (numeriskt ? 'kusk_id' : 'kusk') : (numeriskt ? 'tranare_id' : 'tranare');
}

// Alla starter för en kusk eller tränare (senaste året plus kommande), nyast först
export async function allaStarter(typ, id) {
  const kol = kolumnFor(typ, id), ut = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await supabase.from('trav_starter')
      .select('race_id, datum, bana, lopp_nr, distans, startmetod, startnr, spar, hast, hast_kort, kusk, kusk_id, tranare, tranare_id, struken, plats, res, odds, km_tid')
      .eq(kol, id).order('datum', { ascending: false }).range(from, from + 999);
    if (error) throw error;
    ut.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return ut;
}

// Kuskar eller tränare i form: segrar senaste `dagar` dagarna mot vad oddsen väntade (summan av 1/odds)
export async function formLista(typ, dagar = 30, minStarter = 10) {
  const fran = new Date(); fran.setDate(fran.getDate() - dagar);
  const idF = typ === 'kusk' ? 'kusk_id' : 'tranare_id', namnF = typ === 'kusk' ? 'kusk' : 'tranare';
  const rader = [];
  for (let from = 0; from < 30000; from += 1000) {
    const { data, error } = await supabase.from('trav_starter').select(`race_id, hast_id, ${idF}, ${namnF}, plats, odds, struken, res`)
      .gte('datum', fran.toLocaleDateString('sv-SE')).lt('datum', new Date().toLocaleDateString('sv-SE'))
      .order('race_id').order('hast_id').range(from, from + 999);
    if (error) throw error;
    rader.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  // Oddsen har ATG:s avdrag inräknat, så 1/odds summerar till mer än 1 per lopp.
  // Chansen räknas därför om så att alla hästar i ett lopp tillsammans har 100 %.
  const summa = new Map();
  for (const r of rader) if (!r.struken && r.odds > 1) summa.set(r.race_id, (summa.get(r.race_id) || 0) + 1 / Number(r.odds));
  const per = new Map();
  for (const r of rader) {
    if (r.struken || !r[namnF] || (!r.plats && !r.res)) continue;
    const id = giltigtId(r[idF]) || r[namnF];
    const x = per.get(id) || { id, namn: r[namnF], starter: 0, segrar: 0, vantat: 0 };
    x.starter++; if (r.plats === 1) x.segrar++;
    if (r.odds > 1) x.vantat += 1 / Number(r.odds) / Math.max(1, summa.get(r.race_id) || 1);
    per.set(id, x);
  }
  return [...per.values()].filter((x) => x.starter >= minStarter)
    .map((x) => ({ ...x, vantat: Math.round(x.vantat * 10) / 10, over: Math.round((x.segrar - x.vantat) * 10) / 10 }))
    .sort((a, b) => b.over - a.over).slice(0, 8);
}

// Förra starten för varje häst före ett datum: Map(hast_kort -> start)
export async function forraStarter(kort, fore) {
  const ut = new Map();
  for (let i = 0; i < kort.length; i += 25) {
    // 25 hästar åt gången: Supabase ger högst 1000 rader per fråga, och en häst kan ha många starter
    const { data } = await supabase.from('trav_starter').select('hast_kort, datum, bana, kusk, tranare, distans, startmetod, skor, struken')
      .in('hast_kort', kort.slice(i, i + 25)).lt('datum', fore).eq('struken', false).order('datum', { ascending: false }).limit(1000);
    for (const r of data || []) if (!ut.has(r.hast_kort)) ut.set(r.hast_kort, r);
  }
  return ut;
}
