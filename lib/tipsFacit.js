// Tipsarnas facit: hur ofta varje källas spikar, skrällar och drag vann, och vad 1 kr hade gett.
// Bygger på tips_hastar (vilka hästar tipsen nämnde) och resultaten i travdatabasen.
import { supabase } from './supabase';

const ROLLER = ['spik', 'skrall', 'drag'];
const iDag = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

export async function tipsFacit() {
  const { data: tips, error } = await supabase.from('tips_hastar').select('kalla, datum, hast_kort, roll').in('roll', ROLLER).lt('datum', iDag()).limit(20000);
  if (error) return { fel: true };
  if (!tips?.length) return { rader: [], antal: 0 };
  // Resultaten för de hästar och dagar som tipsen gällde
  const kort = [...new Set(tips.map((t) => t.hast_kort))];
  const fran = tips.reduce((m, t) => (t.datum < m ? t.datum : m), '9999');
  const res = new Map();
  for (let i = 0; i < kort.length; i += 100) {
    const { data } = await supabase.from('trav_starter').select('hast_kort, datum, plats, odds, res, struken').in('hast_kort', kort.slice(i, i + 100)).gte('datum', fran).limit(5000);
    for (const r of data || []) if (r.res && !r.struken) res.set(r.hast_kort + '|' + r.datum, r);
  }
  // En rad per källa och roll. En häst räknas en gång per källa och dag, även om flera tips nämnde den.
  const grupper = new Map(), sett = new Set();
  for (const t of tips) {
    const r = res.get(t.hast_kort + '|' + t.datum);
    if (!r) continue;
    const k = t.kalla.replace(' (YouTube)', ' · YouTube') + '|' + t.roll, unik = k + '|' + t.hast_kort + '|' + t.datum;
    if (sett.has(unik)) continue;
    sett.add(unik);
    if (!grupper.has(k)) grupper.set(k, { kalla: k.split('|')[0], roll: t.roll, antal: 0, vann: 0, topp3: 0, tillbaka: 0 });
    const g = grupper.get(k);
    g.antal++;
    if (r.plats === 1) { g.vann++; g.tillbaka += Number(r.odds) || 0; }
    if (r.plats && r.plats <= 3) g.topp3++;
  }
  const rader = [...grupper.values()].map((g) => ({ ...g, aterbetalning: g.antal ? g.tillbaka / g.antal : 0 }))
    .sort((a, b) => ROLLER.indexOf(a.roll) - ROLLER.indexOf(b.roll) || b.antal - a.antal);
  return { rader, antal: sett.size };
}
