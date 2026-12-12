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

export async function hamtaResultat(datum) {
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
