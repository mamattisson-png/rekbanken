// Odds och spelprocent före start: Omgång och Lördagsläget sparar en ögonblicksbild
// högst var tionde minut medan spelet är öppet, och visar hur det har ändrats.
import { supabase } from './supabase';

export async function sparaOdds(spel) {
  if (!spel?.id || !spel.lopp?.length) return false;
  const forsta = spel.lopp.map((l) => l.start).filter(Boolean).sort()[0];
  if (!forsta || new Date(forsta).getTime() < Date.now()) return false; // spelet har stängt
  const k = 'odds-sparad:' + spel.id;
  try { if (Date.now() - Number(localStorage.getItem(k) || 0) < 10 * 60e3) return false; localStorage.setItem(k, String(Date.now())); } catch {}
  const tid = new Date().toISOString();
  const rader = spel.lopp.flatMap((l) => l.hastar.filter((h) => !h.struken && (h.odds || h.spelprocent != null))
    .map((h) => ({ spel_id: spel.id, avd: l.avd, nr: h.nr, tid, odds: h.odds || null, procent: h.spelprocent ?? null })));
  if (!rader.length) return false;
  const { error } = await supabase.from('trav_odds').insert(rader);
  return !error;
}

// 'avd:nr' -> [{ tid, odds, procent }] äldst först
export async function oddsHistorik(spelId) {
  const m = new Map();
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase.from('trav_odds').select('avd, nr, tid, odds, procent').eq('spel_id', spelId)
      .order('tid').order('avd').order('nr').range(from, from + 999);
    if (error) return m;
    for (const r of data || []) { const k = r.avd + ':' + r.nr; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    if (!data || data.length < 1000) break;
  }
  return m;
}

// Förändring från första ögonblicksbilden till nu. Visas först när det gått minst 30 minuter,
// och bara om oddset ändrats minst 10 % eller spelprocenten minst 2 procentenheter.
// Odds tidigt i spelet bygger på väldigt få spel och svänger mycket, så jämförelsen börjar
// tidigast fyra timmar före loppets start.
export function forandring(lista, oddsNu, procentNu, start) {
  if (!lista?.length) return null;
  const fran = start ? new Date(start).getTime() - 4 * 36e5 : 0;
  const f = lista.find((x) => new Date(x.tid).getTime() >= fran);
  if (!f) return null;
  if (Date.now() - new Date(f.tid).getTime() < 30 * 60e3) return null;
  const ut = { sedan: f.tid };
  if (f.odds && oddsNu && f.odds < 99 && oddsNu < 99 && Math.abs(oddsNu - f.odds) / f.odds >= 0.1) ut.odds = { fran: Number(f.odds), nu: Number(oddsNu) };
  if (f.procent != null && procentNu != null && Math.abs(procentNu - f.procent) >= 2) ut.procent = { fran: Number(f.procent), nu: Number(procentNu) };
  if (!ut.odds && !ut.procent) return null;
  // Pengar på väg in: oddset sjunker eller fler spelar hästen
  ut.in = (ut.odds ? ut.odds.nu < ut.odds.fran : false) || (ut.procent ? ut.procent.nu > ut.procent.fran : false);
  return ut;
}
