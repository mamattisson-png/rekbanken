// Bevakningslistan: hästar med stjärna, och deras kommande starter ur travdatabasen
import { supabase } from './supabase';

const idag = () => new Date().toLocaleDateString('sv-SE');

export async function bevakade() {
  const { data, error } = await supabase.from('bevakning').select('hast_kort, hast, notering, skapad').order('skapad', { ascending: false });
  if (error) return { saknasTabell: true, lista: [] };
  return { lista: data || [] };
}

export async function arBevakad(kort) {
  const { data } = await supabase.from('bevakning').select('hast_kort').eq('hast_kort', kort).maybeSingle();
  return !!data;
}

// Bevakningen med anteckning, eller null om hästen inte bevakas
export async function bevakning(kort) {
  const { data } = await supabase.from('bevakning').select('hast_kort, notering').eq('hast_kort', kort).maybeSingle();
  return data || null;
}

export async function sparaNotering(kort, text) {
  return supabase.from('bevakning').update({ notering: String(text || '').trim().slice(0, 140) || null }).eq('hast_kort', kort);
}

export async function bevaka(kort, hast) {
  const { data: s } = await supabase.auth.getSession();
  return supabase.from('bevakning').upsert({ user_id: s.session.user.id, hast_kort: kort, hast }, { onConflict: 'user_id,hast_kort' });
}

export async function slutaBevaka(kort) {
  return supabase.from('bevakning').delete().eq('hast_kort', kort);
}

// Kommande och senaste starter för en lista hästnycklar: { [kort]: { nasta, senaste } }
export async function starterFor(kort) {
  const ut = Object.fromEntries(kort.map((k) => [k, { nasta: null, senaste: null }]));
  if (!kort.length) return ut;
  const d = idag();
  const { data: kommande } = await supabase.from('trav_starter')
    .select('hast_kort, datum, bana, lopp_nr, startnr, spar, kusk, distans, startmetod, struken')
    .in('hast_kort', kort).gte('datum', d).order('datum', { ascending: true });
  for (const s of kommande || []) if (!ut[s.hast_kort].nasta) ut[s.hast_kort].nasta = s;
  const { data: gamla } = await supabase.from('trav_starter')
    .select('hast_kort, datum, bana, res, plats, odds')
    .in('hast_kort', kort).lt('datum', d).order('datum', { ascending: false }).limit(kort.length * 5);
  for (const s of gamla || []) if (!ut[s.hast_kort].senaste) ut[s.hast_kort].senaste = s;
  return ut;
}
