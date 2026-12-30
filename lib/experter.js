// Experternas ranking: vilka hästar de fria tipskällorna nämner (tips_hastar) och i vilken roll.
// Poäng per roll, och källor som brukar träffa (tipsFacit) väger mer. Påverkar inte bedömningen.
import { supabase } from './supabase';
import { tipsFacit } from './tipsFacit';

const POANG = { spik: 3, drag: 2, skrall: 1.5, namnd: 1, emot: -2 };
export const ROLLNAMN = { spik: 'Spik', drag: 'Drag', skrall: 'Skräll', namnd: 'Nämnd', emot: 'Emot' };
const ORDNING = ['spik', 'drag', 'skrall', 'namnd', 'emot'];

// Källornas vikt: andel topp 3 bland tippade hästar mot snittet. Kräver minst 20 tips, annars 1. Sparas en dag.
async function vikter() {
  const idag = new Date().toLocaleDateString('sv-SE');
  try { const c = JSON.parse(localStorage.getItem('experter-vikter') || 'null'); if (c?.d === idag) return c.v; } catch {}
  const v = {};
  try {
    const f = await tipsFacit();
    const rader = (f.rader || []).filter((r) => r.alla.antal >= 20);
    const snitt = rader.reduce((s, r) => s + r.alla.topp3, 0) / Math.max(1, rader.reduce((s, r) => s + r.alla.antal, 0));
    for (const r of rader) v[r.kalla] = Math.min(1.6, Math.max(0.6, snitt ? (r.alla.topp3 / r.alla.antal) / snitt : 1));
  } catch {}
  try { localStorage.setItem('experter-vikter', JSON.stringify({ d: idag, v })); } catch {}
  return v;
}

// { avd: { kallor, rank: [{ nr, namn, key, poang, roller:{spik:2,..}, antal, plats, tips:[{kalla, roll, lank}]}] } }
export async function experterFor(datum, lopp) {
  const keys = [...new Set(lopp.flatMap((l) => l.hastar.map((h) => h.key)))];
  if (!datum || !keys.length) return {};
  const rader = [];
  for (let i = 0; i < keys.length; i += 150) {
    const { data } = await supabase.from('tips_hastar').select('kalla, lank, roll, hast_kort').eq('datum', datum).in('hast_kort', keys.slice(i, i + 150));
    rader.push(...(data || []));
  }
  // De senaste tipsen direkt från källorna, så att nya tips syns innan de hunnit sparas i databasen
  try {
    const d = await fetch('/api/tips/hastar').then((r) => r.json());
    const finns = new Set(rader.map((r) => r.lank + '|' + r.hast_kort));
    const set = new Set(keys);
    for (const r of d.rader || []) if (r.datum === datum && set.has(r.hast_kort) && !finns.has(r.lank + '|' + r.hast_kort)) rader.push({ kalla: r.kalla, lank: r.lank, roll: r.roll, hast_kort: r.hast_kort });
  } catch {}
  if (!rader.length) return {};
  const v = await vikter();
  const kalla = (k) => String(k || '').replace(' (YouTube)', ' · YouTube');
  const ut = {};
  for (const l of lopp) {
    const perHast = new Map(l.hastar.filter((h) => !h.struken).map((h) => [h.key, h]));
    const tips = rader.filter((r) => perHast.has(r.hast_kort));
    if (!tips.length) continue;
    // En källa räknas en gång per häst, med sin starkaste roll (emot räknas bara om inget annat finns)
    const basta = new Map();
    for (const t of tips) {
      const k = t.hast_kort + '|' + kalla(t.kalla);
      const f = basta.get(k);
      if (!f || ORDNING.indexOf(t.roll) < ORDNING.indexOf(f.roll)) basta.set(k, { ...t, kalla: kalla(t.kalla) });
    }
    const kallor = new Set([...basta.values()].map((t) => t.kalla));
    const rank = [];
    for (const [key, h] of perHast) {
      const mina = [...basta.values()].filter((t) => t.hast_kort === key);
      if (!mina.length) continue;
      const roller = {}; let poang = 0;
      for (const t of mina) { roller[t.roll] = (roller[t.roll] || 0) + 1; poang += (POANG[t.roll] ?? 1) * (v[t.kalla] || 1); }
      rank.push({ nr: h.nr, namn: h.name, key, poang, roller, antal: mina.filter((t) => t.roll !== 'emot').length,
        tips: mina.sort((a, b) => ORDNING.indexOf(a.roll) - ORDNING.indexOf(b.roll)).map((t) => ({ kalla: t.kalla, roll: t.roll, lank: t.lank })) });
    }
    rank.sort((a, b) => b.poang - a.poang);
    rank.forEach((r, i) => { r.plats = r.poang > 0 ? i + 1 : null; });
    ut[l.avd] = { kallor: kallor.size, rank, max: Math.max(...rank.map((r) => r.poang), 1) };
  }
  return ut;
}
