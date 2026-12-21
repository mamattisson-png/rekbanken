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
  const kol = t.typ === 'hast' ? 'hast_kort' : t.typ === 'kusk' ? (t.id === t.namn ? 'kusk' : 'kusk_id') : (t.id === t.namn ? 'tranare' : 'tranare_id');
  const bas = () => supabase.from('trav_starter').select('race_id', { count: 'exact', head: true }).eq(kol, t.id).eq('struken', false);
  const [a, v, p] = await Promise.all([bas(), bas().eq('plats', 1), bas().lte('plats', 3)]);
  return { starter: a.count || 0, segrar: v.count || 0, topp3: p.count || 0 };
}

export async function senasteStarter(t, antal = 10) {
  const kol = t.typ === 'hast' ? 'hast_kort' : t.typ === 'kusk' ? (t.id === t.namn ? 'kusk' : 'kusk_id') : (t.id === t.namn ? 'tranare' : 'tranare_id');
  const { data } = await supabase.from('trav_starter').select('datum, bana, lopp_nr, hast, kusk, tranare, res, odds, struken')
    .eq(kol, t.id).order('datum', { ascending: false }).limit(antal);
  return data || [];
}

export async function databasFinns() {
  const { error, count } = await supabase.from('trav_dagar').select('datum', { count: 'exact', head: true });
  return error ? null : count || 0;
}
