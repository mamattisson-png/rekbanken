// Testar analysen bakåt på lopp som redan är körda. För varje lopp räknas analysen fram
// med bara de starter som fanns före loppet, och jämförs med hur det gick.
// Bygger bara på travdatabasen, aldrig på egna rekar.
import { supabase } from './supabase';
import { analysera } from './forutsattningar';
import { bedom, VIKTER_STANDARD, viktad } from './bedomning';

const KOLUMNER = 'race_id, hast_kort, datum, bana, kusk, tranare, startmetod, distans, spar, tillagg, underlag, skor, vagn, plats, res, galopp, klass_max, odds, struken';
const DELAR = Object.keys(VIKTER_STANDARD);
const dag = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const vila = () => new Promise((r) => setTimeout(r, 0));
const oddsDel = (o) => (o ? (o <= 3 ? 2 : o <= 6 ? 1 : o <= 12 ? 0 : o <= 25 ? -1 : -2) : 0);

// Hämtar starterna i omgångar om 1000: testperioden plus ett år bakåt för hästarnas historik
async function hamta(fran, steg) {
  const ut = [];
  for (let i = 0; i < 200; i++) {
    const { data, error } = await supabase.from('trav_starter').select(KOLUMNER).gte('datum', fran).eq('struken', false)
      .order('datum', { ascending: true }).order('race_id', { ascending: true }).range(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    ut.push(...(data || []));
    steg(`Hämtar starter … ${ut.length.toLocaleString('sv-SE')}`);
    if (!data || data.length < 1000) break;
  }
  return ut;
}

// Bygger upp alla testlopp med varje hästs delar (form, villkor, klass, facit, odds)
export async function byggTest(dagar, steg) {
  const testFran = dag(dagar);
  const rader = await hamta(dag(dagar + 365), steg);
  const perHast = new Map();
  for (const r of rader) { if (!r.res) continue; if (!perHast.has(r.hast_kort)) perHast.set(r.hast_kort, []); perHast.get(r.hast_kort).push(r); }
  const perLopp = new Map();
  for (const r of rader) { if (r.datum < testFran || r.datum >= dag(0) || !r.res) continue; if (!perLopp.has(r.race_id)) perLopp.set(r.race_id, []); perLopp.get(r.race_id).push(r); }
  const lopp = [];
  let i = 0;
  for (const [id, hastar] of perLopp) {
    if (++i % 50 === 0) { steg(`Räknar fram analysen … lopp ${i} av ${perLopp.size}`); await vila(); }
    if (hastar.length < 5 || hastar.filter((h) => h.plats === 1).length !== 1 || hastar.some((h) => !(Number(h.odds) > 1))) continue;
    const ut = [];
    let medHistorik = 0;
    for (const h of hastar) {
      const idag = { datum: h.datum, bana: h.bana, distans: h.distans, startmetod: h.startmetod, spar: h.spar, tillagg: h.tillagg, kusk: h.kusk, tranare: h.tranare,
        skor: h.skor, vagn: h.vagn, underlag: h.underlag, klass_max: h.klass_max, odds: Number(h.odds) };
      const a = analysera(perHast.get(h.hast_kort) || [], idag);
      let delar = { odds: oddsDel(idag.odds) };
      if (a) { delar = bedom({ a, idag, namn: '', v: VIKTER_STANDARD })?.delar || delar; medHistorik++; }
      ut.push({ x: DELAR.map((k) => delar[k] || 0), vann: h.plats === 1, topp3: h.plats && h.plats <= 3, odds: Number(h.odds) });
    }
    // Lopp där de flesta hästarna saknar historik i databasen säger lite om analysen
    if (medHistorik < hastar.length * 0.7) continue;
    lopp.push({ id, datum: hastar[0].datum, bana: hastar[0].bana, hastar: ut });
  }
  lopp.sort((a, b) => a.datum.localeCompare(b.datum));
  return { lopp, antalStarter: rader.length };
}

// Hur det hade gått med en viss viktning: analysens 1:a, vinnaren bland topp 3 och 1 kr på analysens 1:a
export function utvardera(lopp, v) {
  const w = DELAR.map((k) => v[k]);
  let n = 0, ratt = 0, topp3 = 0, tillbaka = 0, fav = 0, favTb = 0, annan = 0, annanRatt = 0, annanTb = 0;
  for (const l of lopp) {
    const p = l.hastar.map((h) => ({ h, s: h.x.reduce((t, x, i) => t + x * w[i], 0) }));
    p.sort((a, b) => b.s - a.s || a.h.odds - b.h.odds);
    const forst = p[0].h, favorit = l.hastar.reduce((a, b) => (b.odds < a.odds ? b : a));
    n++;
    if (forst.vann) { ratt++; tillbaka += forst.odds; }
    if (p.slice(0, 3).some((x) => x.h.vann)) topp3++;
    if (favorit.vann) { fav++; favTb += favorit.odds; }
    if (forst !== favorit) { annan++; if (forst.vann) { annanRatt++; annanTb += forst.odds; } }
  }
  const pr = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  return { lopp: n, ratt: pr(ratt, n), topp3: pr(topp3, n), aterbetalning: n ? Math.round((tillbaka / n) * 100) / 100 : 0,
    favorit: pr(fav, n), favoritAter: n ? Math.round((favTb / n) * 100) / 100 : 0,
    annan, annanRatt: pr(annanRatt, annan), annanAter: annan ? Math.round((annanTb / annan) * 100) / 100 : 0 };
}

// Räknar fram de vikter som bäst förutsäger vinnaren (villkorad logit): sannolikheten för varje
// häst är e^poäng delat med summan i loppet. Små steg uppåt i träffsäkerhet, med en liten broms mot extrema vikter.
export async function traffaVikter(lopp, start = VIKTER_STANDARD, steg) {
  let w = DELAR.map((k) => start[k]);
  const lr = 0.4, broms = 0.002;
  for (let it = 0; it < 250; it++) {
    const g = DELAR.map(() => 0);
    for (const l of lopp) {
      const s = l.hastar.map((h) => Math.exp(h.x.reduce((t, x, i) => t + x * w[i], 0)));
      const sum = s.reduce((a, b) => a + b, 0);
      const vinnare = l.hastar.find((h) => h.vann);
      for (let i = 0; i < w.length; i++) {
        const vantat = l.hastar.reduce((t, h, j) => t + h.x[i] * s[j], 0) / sum;
        g[i] += vinnare.x[i] - vantat;
      }
    }
    w = w.map((x, i) => x + lr * (g[i] / lopp.length - broms * x));
    if (it % 25 === 0) { steg?.(`Trimmar vikterna … ${Math.round((it / 250) * 100)} %`); await vila(); }
  }
  // Skalas så att oddset väger 1, så att nivåerna (Favorit, Vinstchans …) behåller ungefär samma skala
  const o = w[DELAR.indexOf('odds')];
  const skala = o > 0.05 ? o : 1;
  return { ...Object.fromEntries(DELAR.map((k, i) => [k, Math.round((w[i] / skala) * 100) / 100])), skalad: o > 0.05 };
}

// Hela testet: trimma på de äldre 70 % av loppen, kontrollera på de senaste 30 % som vikterna aldrig sett
export async function koraTest(dagar, nuvarande, steg) {
  const { lopp, antalStarter } = await byggTest(dagar, steg);
  if (lopp.length < 30) return { lopp: lopp.length, antalStarter, forFa: true };
  const delning = Math.floor(lopp.length * 0.7);
  const trana = lopp.slice(0, delning), kontroll = lopp.slice(delning);
  const { skalad, ...forslag } = await traffaVikter(trana, nuvarande, steg);
  const nu = utvardera(kontroll, nuvarande), ny = utvardera(kontroll, forslag);
  // Bättre bara om de nya vikterna träffar vinnaren oftare utan att tappa i topp 3
  const battre = ny.ratt > nu.ratt && ny.topp3 >= nu.topp3 - 1;
  return { skalad, battre,
    lopp: lopp.length, antalStarter, fran: lopp[0].datum, till: lopp[lopp.length - 1].datum, kontrollFran: kontroll[0].datum,
    nuvarande, forslag,
    nu, ny, standard: utvardera(kontroll, VIKTER_STANDARD)
  };
}
export { DELAR, viktad };
