// Analysens modell: räknar fram varje hästs vinstchans i loppet. Tränad på travdatabasen
// (se modell.json: period, antal lopp och vikter). Bygger bara på hästens egna starter och oddset,
// aldrig på egna rekar. Chanserna i ett lopp blir tillsammans 100 %.
import M from './modell.json';

const sek = (t) => { const m = String(t || '').match(/^(\d)\.(\d{2}),(\d)/); return m ? +m[1] * 60 + +m[2] + +m[3] / 10 : null; };
const pts = (s) => (s.plats && s.plats < 9 ? s.plats : 9);
const barfota = (sk) => (sk && (sk.fram != null || sk.bak != null) ? (sk.fram === false ? 1 : 0) + (sk.bak === false ? 1 : 0) : null);
const dagMellan = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
export const MODELL = { tranad: M.tranad, lopp: M.lopp, starter: M.starter, fran: M.fran, till: M.till };

// Bästa km-tid senaste fem starterna med samma startsätt, i sekunder per km
export function kmBast5(hist, startmetod) {
  const t = hist.slice(0, 5).filter((s) => s.startmetod === startmetod).map((s) => sek(s.km_tid)).filter(Boolean);
  return t.length ? Math.min(...t) : null;
}

// Uppgifterna för en häst, på samma sätt som i träningen
export function sparGrupper(metod, sp) {
  const a = metod === 'Auto', v = metod === 'Volt';
  return {
    a_1: a && sp === 1 ? 1 : 0, a_2: a && sp === 2 ? 1 : 0, a_3: a && sp === 3 ? 1 : 0, a_45: a && (sp === 4 || sp === 5) ? 1 : 0,
    a_678: a && sp >= 6 && sp <= 8 ? 1 : 0, a_bak: a && sp >= 9 ? 1 : 0,
    v_1: v && sp === 1 ? 1 : 0, v_23: v && (sp === 2 || sp === 3) ? 1 : 0, v_45: v && (sp === 4 || sp === 5) ? 1 : 0, v_bak: v && sp >= 6 ? 1 : 0
  };
}
export function uppgifter({ hist, idag, oddsAndel, kmRel, antal }) {
  const sen5 = hist.slice(0, 5);
  const klasser = hist.map((s) => s.klass_max).filter((x) => x != null);
  const bIdag = barfota(idag.skor), bSen = hist[0] ? barfota(hist[0].skor) : null;
  const pengar = hist.length ? hist.reduce((t, s) => t + (Number(s.prispengar) || 0), 0) / hist.length : null;
  const lo = Math.log(Math.max(oddsAndel, 1e-4));
  const sp = Number(idag.spelprocent);
  return {
    log_odds_andel: lo,
    // Justering för att spelarna över- eller undervärderar storfavoriter och långskott
    lo2: lo * lo,
    // V-spelarnas streck mot vinnaroddset: tycker de två spelarkollektiven olika?
    // Begränsas till det spann som fanns i träningen (99 % av starterna låg mellan -1,9 och 1,0).
    // Utanför det har modellen inget att gå på, och tidiga odds kan ge orimligt stora skillnader.
    streck: sp > 0 ? Math.min(1, Math.max(-1.9, Math.log(Math.max(sp / 100, 0.001) / Math.max(oddsAndel, 1e-4)))) : null,
    topp3_andel: hist.length ? hist.filter((s) => s.plats && s.plats <= 3).length / hist.length : null,
    vinst_andel: hist.length ? hist.filter((s) => s.plats === 1).length / hist.length : null,
    snitt_plac5: sen5.length ? sen5.reduce((t, s) => t + pts(s), 0) / sen5.length : null,
    galopp5: sen5.length ? sen5.filter((s) => s.galopp || s.res === 'galopp').length / sen5.length : null,
    dagar_sedan_log: hist[0] ? Math.log1p(dagMellan(hist[0].datum, idag.datum)) : null,
    senaste_plac: hist[0] ? pts(hist[0]) : null,
    km_bast5_rel: kmRel,
    barfota_idag: bIdag,
    barfota_byte: bIdag != null && bSen != null ? bIdag - bSen : null,
    ny_kusk: hist[0] ? (hist[0].kusk !== idag.kusk ? 1 : 0) : null,
    pengar_log: pengar != null ? Math.log1p(pengar) : null,
    tillagg: (idag.tillagg || 0) / 20,
    alder: idag.alder ?? null,
    klass_diff: idag.klass_max != null && klasser.length ? (idag.klass_max - klasser.reduce((t, x) => t + x, 0) / klasser.length) / 100000 : null,
    n_starter: hist.length,
    antal,
    auto: idag.startmetod === 'Auto' ? 1 : 0,
    distans: (idag.distans || 0) / 1000,
    // Spåret hästen faktiskt startar från (efter strykningar). Spelarna övervärderar innerspår och bakspår i autostart
    // och undervärderar spår 4–5. Varje grupp är 1 eller 0.
    ...sparGrupper(idag.startmetod, Number(idag.spar) || null)
  };
}

// Poäng för en häst: vägd summa av de standardiserade uppgifterna. Saknade uppgifter får träningens median.
export function poang(u) {
  let s = 0;
  for (const c of M.kol) {
    const bas = c.k.endsWith('_s') ? c.k.slice(0, -2) : c.k;
    const x = c.k.endsWith('_s') ? (u[bas] == null ? 1 : 0) : (u[c.k] == null ? M.median[c.k] ?? 0 : u[c.k]);
    s += ((x - c.mu) / (c.sd || 1)) * c.w;
  }
  return s;
}

// Vinstchans för alla hästar i ett lopp. lista: [{ hist, idag, odds }] i samma ordning tillbaka, eller null om odds saknas.
export function chanserILoppet(lista) {
  if (lista.length < 2 || lista.some((x) => !(Number(x.odds) > 1))) return null;
  const inv = lista.reduce((t, x) => t + 1 / Number(x.odds), 0);
  const km = lista.map((x) => kmBast5(x.hist, x.idag.startmetod));
  const finns = km.filter((x) => x != null).sort((a, b) => a - b);
  const mitt = finns.length ? finns[Math.floor(finns.length / 2)] : null;
  const s = lista.map((x, i) => poang(uppgifter({ hist: x.hist, idag: x.idag, oddsAndel: (1 / Number(x.odds)) / inv, kmRel: mitt != null && km[i] != null ? Math.round((mitt - km[i]) * 10) / 10 : null, antal: lista.length })));
  const max = Math.max(...s), e = s.map((x) => Math.exp(x - max)), sum = e.reduce((a, b) => a + b, 0);
  return s.map((x, i) => ({ poang: x, chans: e[i] / sum }));
}

// Läget på skalan efter vinstchansen (gränserna stämmer med hur ofta hästarna faktiskt vann i testet)
export const nivaFranChans = (c) => (c >= 0.35 ? 4 : c >= 0.18 ? 3 : c >= 0.08 ? 2 : c >= 0.03 ? 1 : 0);
// Värdespel: modellens chans gånger oddset över 1,2, det vill säga chansen är minst 20 % större än oddset säger
export const VARDE_GRANS = 1.2;
// Mer än en timme kvar till start: oddset är tidigt och brukar ändras mycket
export const TIDIGT_MS = 3600e3;
export const arVardespel = (chans, odds) => Number(odds) > 1 && chans * Number(odds) > VARDE_GRANS;
