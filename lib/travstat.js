// Statistik ur travdatabasen: spår, far, hästens resultat uppdelat, kusk + tränare.
// Kräver vyerna i supabase/utokning.sql för spår och far. Saknas de visas inget.
import { supabase } from './supabase';

const cache = new Map();
const minne = (k, fn) => { if (!cache.has(k)) cache.set(k, fn().catch(() => null)); return cache.get(k); };
export const procent = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// Spår -> { starter, segrar, topp3 } för en bana och startmetod
export function sparStatistik(bana, startmetod) {
  if (!bana || !startmetod) return Promise.resolve(null);
  return minne('spar|' + bana + '|' + startmetod, async () => {
    // Sparad i webbläsaren i ett dygn: statistiken ändras knappt från dag till dag
    const lsNyckel = 'sparstat|' + bana + '|' + startmetod;
    try { const x = JSON.parse(localStorage.getItem(lsNyckel) || 'null'); if (x && Date.now() - x.t < 864e5) return new Map(x.d.map((r) => [r.spar, r])); } catch {}
    // Färdigräknad tabell (uppdateras varje natt), annars den långsamma vyn
    let { data, error } = await supabase.from('spar_statistik_m').select('spar, starter, segrar, topp3').eq('bana', bana).eq('startmetod', startmetod);
    if (error) ({ data, error } = await supabase.from('spar_statistik').select('spar, starter, segrar, topp3').eq('bana', bana).eq('startmetod', startmetod));
    if (error) return null;
    try { localStorage.setItem(lsNyckel, JSON.stringify({ t: Date.now(), d: data || [] })); } catch {}
    return new Map((data || []).map((r) => [r.spar, r]));
  });
}
export const MIN_SPAR = 30; // färre starter än så från ett spår är för lite att säga något om

export function farStatistik(far) {
  if (!far) return Promise.resolve(null);
  return minne('far|' + far, async () => {
    const { data, error } = await supabase.from('far_statistik').select('*').eq('far', far).maybeSingle();
    return error ? null : data;
  });
}

// Alla starter för en häst senaste året, ur travdatabasen
export async function hastensStarter(hastKort) {
  const { data } = await supabase.from('trav_starter').select('*')
    .eq('hast_kort', hastKort).order('datum', { ascending: false }).limit(500);
  return (data || []).filter((s) => !s.struken && s.res);
}
export const distansKlass = (d) => (!d ? null : d < 1900 ? 'Kort (under 1 900 m)' : d >= 2500 ? 'Lång (2 500 m och mer)' : 'Medel (1 900–2 499 m)');

// Grupperar starter: [{ namn, starter, segrar, topp3 }]
export function gruppera(starter, nyckel) {
  const m = new Map();
  for (const s of starter) {
    const k = nyckel(s); if (!k) continue;
    const g = m.get(k) || { namn: k, starter: 0, segrar: 0, topp3: 0, andra: 0, tredje: 0 };
    g.starter++; if (s.plats === 1) g.segrar++; if (s.plats === 2) g.andra++; if (s.plats === 3) g.tredje++; if (s.plats >= 1 && s.plats <= 3) g.topp3++;
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.starter - a.starter);
}

// Kusk + tränare: för en kusk grupperas starterna per tränare, för en tränare per kusk
export async function samarbeten(typ, id) {
  const kol = typ === 'kusk' ? 'kusk_id' : 'tranare_id';
  const andra = typ === 'kusk' ? ['tranare_id', 'tranare'] : ['kusk_id', 'kusk'];
  const ut = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await supabase.from('trav_starter').select(`${andra[0]}, ${andra[1]}, plats, res, struken`)
      .eq(kol, id).order('datum', { ascending: false }).order('race_id').range(from, from + 999);
    if (error) break;
    ut.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const giltiga = ut.filter((s) => !s.struken && s.res);
  const total = { starter: giltiga.length, segrar: giltiga.filter((s) => s.plats === 1).length };
  const grupper = gruppera(giltiga, (s) => (s[andra[1]] ? (s[andra[0]] && String(s[andra[0]]) !== '0' ? s[andra[0]] : '') + '|' + s[andra[1]] : null))
    .map((g) => { const [gid, namn] = g.namn.split('|'); return { ...g, id: gid || namn, namn }; });
  return { total, grupper };
}

// Banans underlag enligt ATG
const UNDERLAG = { light: 'Lätt bana', 'very light': 'Mycket lätt bana', good: 'God bana', normal: 'Normal bana', heavy: 'Tung bana', 'very heavy': 'Mycket tung bana', winter: 'Vinterbana', soft: 'Mjuk bana' };
export const underlagText = (u) => (!u ? null : UNDERLAG[String(u).toLowerCase()] || String(u));
const kr = (n) => Number(n).toLocaleString('sv-SE') + ' kr';
// Kort rad om en start: klass, prispengar, tillägg, galopp, underlag, spelprocent
export function startDetaljer(s) {
  if (!s) return [];
  return [
    s.land && s.land !== 'SE' && `Utomlands (${s.land})`,
    s.klass_max && `Klass upp till ${kr(s.klass_max)}`,
    s.tillagg > 0 && `Tillägg ${s.tillagg} m`,
    s.galopp && 'Galopp',
    s.prispengar && `Prispengar ${kr(s.prispengar)}`,
    underlagText(s.underlag),
    s.spel && s.spelprocent != null && `${s.spel.toUpperCase()}-${s.avd || ''} spelad ${String(Math.round(s.spelprocent * 10) / 10).replace('.', ',')} %`
  ].filter(Boolean);
}
