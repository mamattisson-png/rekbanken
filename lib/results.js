import { supabase } from './supabase';

// Alla datum (före idag) där någon rek saknar resultat, nyast först
export async function datumUtanResultat() {
  const idag = new Date().toISOString().slice(0, 10);
  const datum = new Set();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('reks').select('race_date')
      .or('result.is.null,result.eq.,spar.is.null,odds.is.null').lt('race_date', idag).not('race_date', 'is', null)
      .order('race_date', { ascending: false }).range(from, from + 999);
    if (error || !data?.length) break;
    data.forEach((r) => datum.add(r.race_date));
    if (data.length < 1000) break;
  }
  return [...datum];
}

// Fyller i resultat från travdatabasen (utan att fråga ATG). Ger { saknade, ifyllda, kvar }.
async function franTravdata(datum) {
  const { data: reks } = await supabase.from('reks').select('id, horse_kort, result, spar, odds')
    .eq('race_date', datum).or('result.is.null,result.eq.,spar.is.null,odds.is.null');
  if (!reks?.length) return { saknade: 0, ifyllda: 0, kvar: 0 };
  const { data: st, error } = await supabase.from('trav_starter').select('hast_kort, res, spar, startnr, distans, startmetod, odds, bana')
    .eq('datum', datum).in('hast_kort', [...new Set(reks.map((r) => r.horse_kort))]);
  if (error) return { saknade: reks.length, ifyllda: 0, kvar: reks.length };
  const karta = new Map((st || []).filter((x) => x.res).map((x) => [x.hast_kort, x]));
  let ifyllda = 0, kvar = 0;
  for (const r of reks) {
    const h = karta.get(r.horse_kort);
    if (!h) { kvar++; continue; }
    const u = {};
    if (!r.result) u.result = h.res;
    if (r.spar == null && h.spar) Object.assign(u, { spar: h.spar, start_nr: h.startnr, distans: h.distans, startmetod: h.startmetod });
    if (r.odds == null && h.odds) u.odds = h.odds;
    if (Object.keys(u).length) { const { error: e } = await supabase.from('reks').update(u).eq('id', r.id); if (!e) ifyllda++; }
  }
  return { saknade: reks.length, ifyllda, kvar };
}

export async function hamtaResultat(datum) {
  // Först travdatabasen, sedan ATG för det som saknas
  let lokalt = { saknade: 0, ifyllda: 0, kvar: 1 };
  try { lokalt = await franTravdata(datum); } catch {}
  if (!lokalt.kvar) return { date: datum, saknade: lokalt.saknade, ifyllda: lokalt.ifyllda, kalla: 'travdatabasen' };
  const r = await hamtaFranAtg(datum);
  return { ...r, ifyllda: (r.ifyllda || 0) + lokalt.ifyllda, saknade: Math.max(r.saknade || 0, lokalt.saknade) };
}

async function hamtaFranAtg(datum) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch('/api/atg/results?date=' + datum, { headers: { Authorization: 'Bearer ' + token } });
  return res.json();
}

// Körs i bakgrunden när appen öppnas: de senaste dagarna utan resultat
export async function autoResultat(max = 5) {
  const key = 'resultat-senast';
  const idag = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem(key) === idag) return;
  localStorage.setItem(key, idag);
  const lista = (await datumUtanResultat()).slice(0, max);
  for (const d of lista) {
    try { await hamtaResultat(d); } catch {}
  }
}
