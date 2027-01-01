// Travdatabasen i webbläsaren: hämtar dagar via /api/atg/dag och sparar i Supabase.
import { supabase } from './supabase';

// Tre år bakåt: två år att träna och testa analysen på, plus ett år historik för de äldsta loppen
export const DAGAR_BAKAT = 1095;
const iso = (d) => d.toLocaleDateString('sv-SE');

// Alla datum från igår och bakåt (idag är inte klart än)
export function datumBakat(antal = DAGAR_BAKAT) {
  const ut = [], d = new Date();
  for (let i = 1; i <= antal; i++) { const x = new Date(d); x.setDate(d.getDate() - i); ut.push(iso(x)); }
  return ut;
}

// Version 2 = dagen är hämtad med stam (far och morfar). Äldre dagar hämtas om i bakgrunden
// när utokning.sql har körts, så att stamstatistiken fylls på bakåt.
const VERSION = 3; // 3 = även land, spelprocent, klass, tillägg, ålder, galopp m.m.
// Kolumnergrupper som kräver att en SQL-fil körts. Saknas en kolumn sparas utan den gruppen.
const GRUPPER = {
  stam: ['far', 'morfar'],
  mer: ['land', 'galopp', 'prispengar', 'tillagg', 'alder', 'kon', 'klass', 'klass_max', 'underlag', 'spel', 'avd', 'spelprocent']
};
const saknas = new Set(); // grupper vars kolumner inte finns än
let medVersion = null;   // false om kolumnen version inte finns än

export async function hamtadeDagar() {
  const ut = new Set();
  for (let from = 0; ; from += 1000) {
    let { data, error } = medVersion === false ? { error: true } : await supabase.from('trav_dagar').select('datum, version').order('datum').range(from, from + 999);
    if (error) {
      medVersion = false;
      ({ data, error } = await supabase.from('trav_dagar').select('datum').order('datum').range(from, from + 999));
      if (error) throw error;
    } else medVersion = true;
    (data || []).forEach((r) => { if (!medVersion || (r.version || 1) >= VERSION) ut.add(r.datum); });
    if (!data || data.length < 1000) break;
  }
  return ut;
}

async function sparaStarter(rader) {
  const tvatta = (r) => { const x = { ...r }; for (const g of saknas) for (const k of GRUPPER[g]) delete x[k]; return x; };
  for (let i = 0; i < rader.length; i += 500) {
    const del = rader.slice(i, i + 500);
    let error;
    for (let forsok = 0; forsok < 3; forsok++) {
      ({ error } = await supabase.from('trav_starter').upsert(del.map(tvatta), { onConflict: 'race_id,hast_id' }));
      if (!error) break;
      const m = String(error.message || '');
      const grupp = Object.keys(GRUPPER).find((g) => !saknas.has(g) && GRUPPER[g].some((k) => m.includes(`'${k}'`) || m.includes(`"${k}"`) || m.includes(` ${k} `)));
      if (!grupp) break;
      saknas.add(grupp); // kolumnerna finns inte än: spara utan dem
    }
    if (error) throw new Error(error.message);
  }
}

export async function status() {
  const [{ count: dagar, error }, { count: starter }, { data: senast }] = await Promise.all([
    supabase.from('trav_dagar').select('datum', { count: 'exact', head: true }),
    supabase.from('trav_starter').select('race_id', { count: 'estimated', head: true }), // uppskattat: exakt räkning tog över 4 sekunder
    supabase.from('trav_dagar').select('datum').order('datum', { ascending: false }).limit(1)
  ]);
  if (error) return { saknasTabell: true };
  // Dagar som är hämtade med stam (finns bara när utokning.sql är körd)
  const { count: medStamDagar, error: e2 } = await supabase.from('trav_dagar').select('datum', { count: 'exact', head: true }).gte('version', VERSION);
  return { dagar: dagar || 0, starter: starter || 0, senast: senast?.[0]?.datum || null, medStam: e2 ? null : medStamDagar || 0 };
}

// Hämtar och sparar en dag. Ger { lopp, starter } eller kastar fel.
export async function hamtaDag(datum) {
  const r = await fetch('/api/atg/dag?date=' + datum).then((x) => x.json());
  if (r.error) throw new Error(r.error);
  await sparaStarter(r.starter);
  // En dag med lopp som inte gick att hämta markeras inte som klar, så den provas igen nästa gång.
  // Idag och framåt markeras aldrig: där kommer resultat och strykningar senare.
  if (!r.saknade && datum < iso(new Date())) {
    const rad = { datum, lopp: r.lopp, starter: r.starter.length, hamtad: new Date().toISOString() };
    if (medVersion && !saknas.size) rad.version = VERSION;
    const { error } = await supabase.from('trav_dagar').upsert(rad);
    if (error) throw new Error(error.message);
  }
  return { lopp: r.lopp, starter: r.starter.length, saknade: r.saknade };
}

// Fyller i saknade dagar de senaste `antal` dagarna, nyast först
export async function fyllI({ antal = DAGAR_BAKAT, paus = 800, stopp = () => false, onDag = () => {} } = {}) {
  const klara = await hamtadeDagar();
  const kvar = datumBakat(antal).filter((d) => !klara.has(d));
  for (let i = 0; i < kvar.length; i++) {
    if (stopp()) break;
    let r;
    try { r = await hamtaDag(kvar[i]); } catch (e) { r = { error: e.message }; }
    onDag({ datum: kvar[i], i: i + 1, av: kvar.length, ...r });
    if (paus) await new Promise((ok) => setTimeout(ok, paus));
  }
  return kvar.length;
}

// Kommande dagar (idag och sex dagar framåt): startlistor för bevakningen. Högst var tredje timme.
export async function fyllKommande({ dagar = 6, paus = 300 } = {}) {
  try {
    const senast = Number(localStorage.getItem('travdata-kommande') || 0);
    if (Date.now() - senast < 3 * 3600e3) return;
    localStorage.setItem('travdata-kommande', String(Date.now()));
  } catch {}
  const d = new Date();
  for (let i = 0; i <= dagar; i++) {
    const x = new Date(d); x.setDate(d.getDate() + i);
    try { await hamtaDag(iso(x)); } catch {}
    if (paus) await new Promise((ok) => setTimeout(ok, paus));
  }
}
