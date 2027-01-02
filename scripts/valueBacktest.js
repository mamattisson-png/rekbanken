// Backtest av value-strategi.
// Körs mot historisk data i Supabase (trav_starter).
// Använder modellens chans och jämför mot slutodds.
//
// Kör med: node scripts/valueBacktest.js
// (kräver NEXT_PUBLIC_SUPABASE_URL och NEXT_PUBLIC_SUPABASE_ANON_KEY)

import { createClient } from '@supabase/supabase-js';
import { chanserILoppet } from '../lib/modell.js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  { auth: { persistSession: false } }
);

const KOLUMNER = 'race_id, hast_kort, datum, bana, kusk, tranare, startmetod, distans, spar, tillagg, underlag, skor, vagn, plats, res, galopp, klass_max, odds, struken, spelprocent';

async function hamta(fran) {
  const ut = [];
  for (let i = 0; i < 300; i++) {
    const { data, error } = await supabase
      .from('trav_starter')
      .select(KOLUMNER)
      .gte('datum', fran)
      .eq('struken', false)
      .order('datum', { ascending: true })
      .range(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    ut.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return ut;
}

function byggHistorik(rader) {
  const perHast = new Map();
  for (const r of rader) {
    if (!r.res) continue;
    if (!perHast.has(r.hast_kort)) perHast.set(r.hast_kort, []);
    perHast.get(r.hast_kort).push(r);
  }
  return perHast;
}

async function main() {
  const dagar = Number(process.argv[2]) || 180;
  const fran = new Date(Date.now() - dagar * 864e5).toISOString().slice(0, 10);
  console.log(`Hämtar data från ${fran}...`);

  const rader = await hamta(new Date(Date.now() - (dagar + 400) * 864e5).toISOString().slice(0, 10));
  console.log(`${rader.length.toLocaleString('sv-SE')} starter`);

  const perHast = byggHistorik(rader);
  const perLopp = new Map();
  for (const r of rader) {
    if (r.datum < fran || !r.res || !r.odds) continue;
    if (!perLopp.has(r.race_id)) perLopp.set(r.race_id, []);
    perLopp.get(r.race_id).push(r);
  }

  const resultat = { spel: 0, vinster: 0, insats: 0, tillbaka: 0, perTroskel: {} };
  const trosklar = [1.2, 1.3, 1.5];

  let i = 0;
  for (const [raceId, hastar] of perLopp) {
    if (++i % 100 === 0) process.stdout.write(`\rLopp ${i}/${perLopp.size}`);
    if (hastar.length < 5 || hastar.filter(h => h.plats === 1).length !== 1) continue;
    if (hastar.some(h => !(Number(h.odds) > 1))) continue;

    const lista = hastar.map(h => ({
      hist: (perHast.get(h.hast_kort) || []).filter(s => s.datum < h.datum),
      idag: {
        datum: h.datum, bana: h.bana, distans: h.distans, startmetod: h.startmetod,
        spar: h.spar, tillagg: h.tillagg, kusk: h.kusk, skor: h.skor,
        klass_max: h.klass_max, alder: h.alder, spelprocent: h.spelprocent
      },
      odds: Number(h.odds)
    }));

    const chanser = chanserILoppet(lista);
    if (!chanser) continue;

    hastar.forEach((h, idx) => {
      const chans = chanser[idx]?.chans;
      if (!chans) return;
      const odds = Number(h.odds);
      const value = chans * odds;

      for (const t of trosklar) {
        if (value >= t && odds <= 20) {
          if (!resultat.perTroskel[t]) resultat.perTroskel[t] = { spel: 0, vinster: 0, insats: 0, tillbaka: 0 };
          const r = resultat.perTroskel[t];
          r.spel++;
          r.insats += 1;
          if (h.plats === 1) {
            r.vinster++;
            r.tillbaka += odds;
          }
        }
      }
    });
  }

  console.log('\n\n=== Value-backtest ===');
  console.log(`Period: ${fran} → idag (${perLopp.size} lopp)\n`);

  for (const t of trosklar) {
    const r = resultat.perTroskel[t];
    if (!r || r.spel === 0) {
      console.log(`Tröskel ${t}: inga spel`);
      continue;
    }
    const roi = ((r.tillbaka / r.insats) - 1) * 100;
    const traff = (r.vinster / r.spel) * 100;
    console.log(`Tröskel ${t.toFixed(1)}:`);
    console.log(`  Spel: ${r.spel}`);
    console.log(`  Vinster: ${r.vinster} (${traff.toFixed(1)} %)`);
    console.log(`  Insats: ${r.insats} kr`);
    console.log(`  Tillbaka: ${r.tillbaka.toFixed(0)} kr`);
    console.log(`  ROI: ${roi >= 0 ? '+' : ''}${roi.toFixed(1)} %\n`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
