// Sök i travdatabasen: hästar, kuskar och tränare
import { supabase } from './supabase';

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
      const id = r[idF] || r[namnF];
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
  const numeriskt = /^\d+$/.test(String(id));
  if (typ === 'hast') return 'hast_kort';
  return typ === 'kusk' ? (numeriskt ? 'kusk_id' : 'kusk') : (numeriskt ? 'tranare_id' : 'tranare');
}

// Alla starter för en kusk eller tränare (senaste året plus kommande), nyast först
export async function allaStarter(typ, id) {
  const kol = kolumnFor(typ, id), ut = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await supabase.from('trav_starter')
      .select('race_id, datum, bana, lopp_nr, distans, startmetod, startnr, spar, hast, hast_kort, kusk, tranare, struken, plats, res, odds, km_tid')
      .eq(kol, id).order('datum', { ascending: false }).range(from, from + 999);
    if (error) throw error;
    ut.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return ut;
}
