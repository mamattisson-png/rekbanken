// Tipsarnas facit: hur ofta varje källas spikar, skrällar och drag vann, och vad 1 kr hade gett.
// Bygger på tips_hastar (vilka hästar tipsen nämnde) och resultaten i travdatabasen.
import { supabase } from './supabase';

const ROLLER = ['spik', 'skrall', 'drag'];
const iDag = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

// Resultatet sparas i webbläsaren i sex timmar: facit ändras bara när nya lopp har körts.
const LS = 'tipsfacit-v1';
export function glomTipsFacit() { try { localStorage.removeItem(LS); } catch {} }
export async function tipsFacit({ farsk = false } = {}) {
  if (!farsk) { try { const x = JSON.parse(localStorage.getItem(LS) || 'null'); if (x && Date.now() - x.t < 6 * 3600e3) return x.d; } catch {} }
  const d = await raknaTipsFacit();
  if (!d.fel) try { localStorage.setItem(LS, JSON.stringify({ t: Date.now(), d })); } catch {}
  return d;
}
async function raknaTipsFacit() {
  // Databasen lämnar högst 1000 rader per fråga, så vi hämtar sida för sida
  const tips = [];
  for (let i = 0; i < 100; i++) {
    const { data, error } = await supabase.from('tips_hastar').select('kalla, datum, hast_kort, roll').in('roll', ROLLER).lt('datum', iDag()).order('id').range(i * 1000, i * 1000 + 999);
    if (error) return { fel: true };
    tips.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  if (!tips?.length) return { rader: [], antal: 0 };
  // Resultaten för de hästar och dagar som tipsen gällde
  const kort = [...new Set(tips.map((t) => t.hast_kort))];
  const fran = tips.reduce((m, t) => (t.datum < m ? t.datum : m), '9999');
  const res = new Map();
  // Sex frågor åt gången i stället för en i taget
  const delar = [];
  for (let i = 0; i < kort.length; i += 50) delar.push(kort.slice(i, i + 50));
  const hamtaDel = async (del) => {
    for (let s = 0; s < 20; s++) {
      const { data } = await supabase.from('trav_starter').select('hast_kort, datum, plats, odds, res, struken').in('hast_kort', del).gte('datum', fran).order('race_id').range(s * 1000, s * 1000 + 999);
      for (const r of data || []) if (r.res && !r.struken) res.set(r.hast_kort + '|' + r.datum, r);
      if (!data || data.length < 1000) break;
    }
  };
  for (let i = 0; i < delar.length; i += 6) await Promise.all(delar.slice(i, i + 6).map(hamtaDel));
  // En rad per källa: spikar, skrällar och alla tippade hästar (spik, skräll eller lyft fram på annat sätt).
  // En häst räknas en gång per källa och dag i varje kolumn, även om flera tips nämnde den.
  const ny = () => ({ antal: 0, vann: 0, topp3: 0, tillbaka: 0 });
  const kallor = new Map(), sett = new Set();
  const lagg = (g, r) => { g.antal++; if (r.plats === 1) { g.vann++; g.tillbaka += Number(r.odds) || 0; } if (r.plats && r.plats <= 3) g.topp3++; };
  for (const t of tips) {
    const r = res.get(t.hast_kort + '|' + t.datum);
    if (!r) continue;
    const namn = t.kalla.replace(' (YouTube)', ' · YouTube');
    if (!kallor.has(namn)) kallor.set(namn, { kalla: namn, spik: ny(), skrall: ny(), alla: ny() });
    const k = kallor.get(namn);
    for (const kol of [t.roll === 'spik' ? 'spik' : t.roll === 'skrall' ? 'skrall' : null, 'alla']) {
      if (!kol) continue;
      const unik = namn + '|' + kol + '|' + t.hast_kort + '|' + t.datum;
      if (sett.has(unik)) continue;
      sett.add(unik);
      lagg(k[kol], r);
    }
  }
  const klar = (g) => ({ ...g, aterbetalning: g.antal ? g.tillbaka / g.antal : 0 });
  const rader = [...kallor.values()].map((k) => ({ kalla: k.kalla, spik: klar(k.spik), skrall: klar(k.skrall), alla: klar(k.alla) })).sort((a, b) => b.alla.antal - a.alla.antal);
  return { rader, antal: rader.reduce((t, r) => t + r.alla.antal, 0) };
}
