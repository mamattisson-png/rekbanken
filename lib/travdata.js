// Travdatabasen i webbläsaren: hämtar dagar via /api/atg/dag och sparar i Supabase.
import { supabase } from './supabase';

export const DAGAR_BAKAT = 365;
const iso = (d) => d.toLocaleDateString('sv-SE');

// Alla datum från igår och bakåt (idag är inte klart än)
export function datumBakat(antal = DAGAR_BAKAT) {
  const ut = [], d = new Date();
  for (let i = 1; i <= antal; i++) { const x = new Date(d); x.setDate(d.getDate() - i); ut.push(iso(x)); }
  return ut;
}

// Version 2 = dagen är hämtad med stam (far och morfar). Äldre dagar hämtas om i bakgrunden
// när utokning.sql har körts, så att stamstatistiken fylls på bakåt.
const VERSION = 2;
let medStam = true;      // false om kolumnerna far/morfar inte finns än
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
  const utanStam = (r) => { const { far: _f, morfar: _m, ...x } = r; return x; };
  for (let i = 0; i < rader.length; i += 500) {
    const del = rader.slice(i, i + 500);
    let { error } = await supabase.from('trav_starter').upsert(medStam ? del : del.map(utanStam), { onConflict: 'race_id,hast_id' });
    if (error && medStam && /far|morfar/.test(error.message || '')) {
      medStam = false; // kolumnerna finns inte än: spara utan stam
      ({ error } = await supabase.from('trav_starter').upsert(del.map(utanStam), { onConflict: 'race_id,hast_id' }));
    }
    if (error) throw new Error(error.message);
  }
}

export async function status() {
  const [{ count: dagar, error }, { count: starter }, { data: senast }] = await Promise.all([
    supabase.from('trav_dagar').select('datum', { count: 'exact', head: true }),
    supabase.from('trav_starter').select('race_id', { count: 'exact', head: true }),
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
    if (medVersion && medStam) rad.version = VERSION;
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
