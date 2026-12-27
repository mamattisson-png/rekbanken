// Hittar rekar även när hästnamnet är felstavat ("Roosvelt" -> "Roosevelt").
import { supabase } from './supabase';

let cache = null, cacheTid = 0;

// Alla hästnycklar användaren har rekar om. Sparas i webbläsaren så att sidan inte behöver vänta:
// en sparad lista (högst ett dygn gammal) används direkt och uppdateras i bakgrunden efter 10 min.
async function hamtaNycklar() {
  const set = new Set();
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from('reks').select('horse_kort').order('id').range(from, from + 999);
    (data || []).forEach((r) => r.horse_kort && set.add(r.horse_kort));
    if (!data || data.length < 1000) break;
  }
  cache = [...set]; cacheTid = Date.now();
  try { localStorage.setItem('rek-nycklar', JSON.stringify({ t: cacheTid, l: cache })); } catch (e) {}
  return cache;
}
let pagaende = null;
export async function allaNycklar() {
  if (cache && Date.now() - cacheTid < 600000) return cache;
  if (!cache) {
    try { const x = JSON.parse(localStorage.getItem('rek-nycklar') || 'null'); if (x && Date.now() - x.t < 864e5) { cache = x.l; cacheTid = x.t; } } catch (e) {}
  }
  if (cache) {
    if (Date.now() - cacheTid >= 600000 && !pagaende) pagaende = hamtaNycklar().finally(() => { pagaende = null; });
    return cache;
  }
  if (!pagaende) pagaende = hamtaNycklar().finally(() => { pagaende = null; });
  return pagaende;
}
// Nya rekar ska synas direkt i listan över nycklar
export function glomNycklar() { cache = null; try { localStorage.removeItem('rek-nycklar'); } catch (e) {} }

export function avstand(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let minRad = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < minRad) minRad = cur[j];
    }
    if (minRad > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const tillatet = (n) => (n >= 10 ? 2 : n >= 5 ? 1 : 0);

// För varje nyckel: den egna plus närmaste stavningar som finns i databasen
export async function liknande(nycklar) {
  const lista = await allaNycklar();
  const finns = new Set(lista);
  const ut = {};
  for (const k of nycklar) {
    ut[k] = [k];
    if (finns.has(k) || !k) continue;
    const max = tillatet(k.length);
    if (!max) continue;
    let bast = max + 1, kandidater = [];
    for (const l of lista) {
      const d = avstand(k, l, max);
      if (d < bast) { bast = d; kandidater = [l]; } else if (d === bast) kandidater.push(l);
    }
    if (bast <= max && kandidater.length <= 2) ut[k].push(...kandidater);
  }
  return ut;
}

// Hämtar rekar för nycklarna, inklusive närliggande stavningar. Returnerar { [nyckel]: [rekar] }
export async function rekarFor(nycklar, { kolumner = '*', filter } = {}) {
  const alias = await liknande(nycklar);
  const tillbaka = {};
  for (const [k, lista] of Object.entries(alias)) for (const l of lista) (tillbaka[l] ||= []).push(k);
  const alla = Object.keys(tillbaka);
  const by = {};
  for (let i = 0; i < alla.length; i += 150) {
    let q = supabase.from('reks').select(kolumner.includes('horse_kort') || kolumner === '*' ? kolumner : kolumner + ', horse_kort')
      .in('horse_kort', alla.slice(i, i + 150)).order('race_date', { ascending: false, nullsFirst: false });
    if (filter) q = filter(q);
    const { data } = await q;
    for (const r of data || []) for (const k of tillbaka[r.horse_kort] || []) (by[k] ||= []).push({ ...r, annanStavning: r.horse_kort !== k });
  }
  return by;
}
