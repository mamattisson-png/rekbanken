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

// Viktad formkurva: senaste starter väger mer
function formKurvaViktad(hist, n = 6) {
  const vikter = [1.0, 0.85, 0.7, 0.55, 0.4, 0.3];
  const senaste = hist.slice(0, n);
  let sum = 0, viktSum = 0;
  senaste.forEach((s, i) => {
    if (s.plats && s.plats < 9) {
      sum += s.plats * (vikter[i] || 0.25);
      viktSum += vikter[i] || 0.25;
    }
  });
  return viktSum > 0 ? sum / viktSum : null;
}

// Bana × distans-form
function banaDistansForm(hist, bana, distans, tolerans = 200) {
  if (!bana || !distans) return null;
  const relevanta = hist.filter(s =>
    s.bana === bana &&
    s.distans && Math.abs(s.distans - distans) <= tolerans &&
    s.plats && s.plats < 9
  );
  if (relevanta.length < 2) return null;
  const snitt = relevanta.reduce((a, s) => a + s.plats, 0) / relevanta.length;
  const vinst = relevanta.filter(s => s.plats === 1).length / relevanta.length;
  return { snitt, vinst, n: relevanta.length };
}

export function uppgifter({ hist, idag, oddsAndel, kmRel, antal, kuskStat = null, sparStat = null, faltKm = null }) {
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
    ...sparGrupper(idag.startmetod, Number(idag.spar) || null),
    // Förberäknad statistik (nattligt cron-jobb)
    kusk_bana_vinst: kuskStat?.vinst_procent ?? null,
    spar_bana_vinst: sparStat?.vinst_procent ?? null,
    // Enklare features som kan beräknas på hästens egen historik
    form_viktad: formKurvaViktad(hist),
    bana_distans_snitt: banaDistansForm(hist, idag.bana, idag.distans)?.snitt ?? null,
    bana_distans_vinst: banaDistansForm(hist, idag.bana, idag.distans)?.vinst ?? null,
    km_mot_median: (faltKm?.median != null && kmRel != null) ? (faltKm.median - kmRel) : null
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
  if (lista.length < 2 || lista.some((x) => !(Number(x.odds) > 1)) || utanRiktigaOdds(lista)) return null;
  const inv = lista.reduce((t, x) => t + 1 / Number(x.odds), 0);
  const km = lista.map((x) => kmBast5(x.hist, x.idag.startmetod));
  const finns = km.filter((x) => x != null).sort((a, b) => a - b);
  const mitt = finns.length ? finns[Math.floor(finns.length / 2)] : null;
  const s = lista.map((x, i) => poang(uppgifter({ hist: x.hist, idag: x.idag, oddsAndel: (1 / Number(x.odds)) / inv, kmRel: mitt != null && km[i] != null ? Math.round((mitt - km[i]) * 10) / 10 : null, antal: lista.length, kuskStat: x.kuskStat, sparStat: x.sparStat })));
  const max = Math.max(...s), e = s.map((x) => Math.exp(x - max)), sum = e.reduce((a, b) => a + b, 0);
  return s.map((x, i) => ({ poang: x, chans: e[i] / sum }));
}

// Läget på skalan efter vinstchansen (gränserna stämmer med hur ofta hästarna faktiskt vann i testet)
export const nivaFranChans = (c) => (c >= 0.35 ? 4 : c >= 0.18 ? 3 : c >= 0.08 ? 2 : c >= 0.03 ? 1 : 0);
// Värdespel: modellens chans gånger oddset över 1,3, det vill säga chansen är minst 30 % större än oddset säger, och oddset högst 20.
// Bakåttest på alla svenska lopp 2022–2023 (slutodds): gränsen 1,2 gav 1,04 kr per krona, 1,3 med odds högst 20 gav 1,35 kr (336 spel).
export const VARDE_GRANS = 1.3;
export const VARDE_MAX_ODDS = 20;
// Mer än en timme kvar till start: oddset är tidigt och brukar ändras mycket
export const TIDIGT_MS = 3600e3;
// ATG visar 99,99 på alla hästar innan spelet har fått insatser. Är minst hälften 99,99 finns inga riktiga odds än.
export const utanRiktigaOdds = (lista) => lista.filter((x) => Number(x.odds) >= 99.99).length * 2 >= lista.length;
export const arVardespel = (chans, odds) => Number(odds) > 1 && Number(odds) <= VARDE_MAX_ODDS && chans * Number(odds) > VARDE_GRANS;

// ---------- Varför? Vad som flyttar hästens chans bort från oddset ----------
// Varje grupp av uppgifter ger ett bidrag till poängen. Det som räknas är bidraget jämfört med snittet i loppet,
// eftersom bara skillnaden mellan hästarna påverkar chansen. exp(skillnaden) = hur mycket chansen multipliceras.
const GRUPPER = {
  streck: ['streck'], oddsniva: ['lo2'], spar: ['a_1', 'a_2', 'a_3', 'a_45', 'a_678', 'a_bak', 'v_1', 'v_23', 'v_45', 'v_bak'],
  skor: ['barfota_idag', 'barfota_byte'], alder: ['alder'], tillagg: ['tillagg'], vila: ['dagar_sedan_log'],
  form: ['snitt_plac5', 'senaste_plac', 'topp3_andel', 'vinst_andel'], tider: ['km_bast5_rel'], galopp: ['galopp5'],
  erfarenhet: ['n_starter'], pengar: ['pengar_log'], kusk: ['ny_kusk'], klass: ['klass_diff'],
};
function bidrag(u) {
  const ut = {};
  for (const c of M.kol) {
    const bas = c.k.endsWith('_s') ? c.k.slice(0, -2) : c.k;
    const g = Object.keys(GRUPPER).find((k) => GRUPPER[k].includes(bas));
    if (!g) continue;
    const x = c.k.endsWith('_s') ? (u[bas] == null ? 1 : 0) : (u[c.k] == null ? M.median[c.k] ?? 0 : u[c.k]);
    ut[g] = (ut[g] || 0) + ((x - c.mu) / (c.sd || 1)) * c.w;
  }
  return ut;
}
const pr = (x) => (x == null ? '–' : Math.round(x * 100) + ' %');
const sparNamn = (u) => { const k = Object.keys(u).find((k) => /^[av]_/.test(k) && u[k] === 1); return k; };
function rad(g, u, f, x) {
  const upp = f > 1;
  const tal = x.idag || {}, metod = tal.startmetod === 'Auto' ? 'autostart' : 'voltstart';
  switch (g) {
    case 'streck': return { t: upp ? 'Spelas mer i V-spelen' : 'Spelas mindre i V-spelen', d: `${tal.spel || 'V-spelet'}: ${pr((tal.spelprocent || 0) / 100)} av spelarna, vinnaroddset motsvarar ${pr(x.oddsAndel)}. När ${upp ? 'systemspelarna tror mer än vinnarspelarna' : 'systemspelarna tror mindre än vinnarspelarna'} brukar de ha rätt.` };
    case 'oddsniva': return { t: x.odds < 4 ? 'Storfavorit' : x.odds > 25 ? 'Långskott' : 'Mellanodds', d: x.odds < 4 ? 'Storfavoriter vinner något oftare än oddset säger.' : x.odds > 25 ? 'Långskott vinner mer sällan än oddset säger. Spelarna övervärderar skrällar.' : 'Hästar i den här oddsnivån vinner oftare än oddset säger.' };
    case 'spar': { const k = sparNamn(u); const sp = tal.spar || ''; return { t: `Spår ${sp} i ${metod}${tal.sparLottat && tal.sparLottat !== sp ? ` (flyttat in från ${tal.sparLottat})` : ''}`, d: upp ? 'Hästar från det spåret vinner oftare än oddset säger.' : 'Hästar från det spåret vinner mer sällan än oddset säger.' }; }
    case 'skor': return { t: u.barfota_byte > 0 ? 'Tar av skorna' : u.barfota_byte < 0 ? 'Sätter på skorna' : u.barfota_idag > 0 ? 'Barfota' : 'Skodd', d: u.barfota_byte > 0 ? 'Barfota idag men inte senast. Det ger ofta ett lyft som spelarna inte räknar fullt ut.' : u.barfota_byte < 0 ? 'Barfota senast men skodd idag.' : u.barfota_idag > 0 ? 'Barfota även senast.' : 'Skodd, som de flesta i fältet inte är.' };
    case 'alder': return { t: `${u.alder} år`, d: upp ? 'Yngre hästar vinner oftare än oddset säger.' : 'Äldre hästar vinner mer sällan än oddset säger.' };
    case 'tillagg': return { t: u.tillagg > 0 ? `${Math.round(u.tillagg * 20)} m tillägg` : 'Inget tillägg', d: upp ? 'Startar före hästarna med tillägg.' : 'Ska springa längre än en del av fältet.' };
    case 'vila': { const d = u.dagar_sedan_log != null ? Math.round(Math.expm1(u.dagar_sedan_log)) : null; return { t: d != null ? `${d} dagar sedan senaste start` : 'Okänd vila', d: d != null && d > 90 ? 'Comeback efter lång vila. Sådana hästar vinner mer sällan än oddset säger.' : upp ? 'Har tävlat nyligen.' : 'Längre uppehåll än fältet i övrigt.' }; }
    case 'form': return { t: upp ? 'Formen' : 'Formen', d: `Topp 3 i ${pr(u.topp3_andel)} av starterna senaste året, vinst i ${pr(u.vinst_andel)}.` };
    case 'tider': return { t: upp ? 'Snabba km-tider' : 'Långsamma km-tider', d: u.km_bast5_rel != null ? `Bästa km-tid senaste fem starterna är ${Math.abs(u.km_bast5_rel).toLocaleString('sv-SE')} s ${u.km_bast5_rel >= 0 ? 'snabbare' : 'långsammare'} än fältets mitt.` : 'Saknar jämförbara tider.' };
    case 'galopp': return { t: upp ? 'Säker' : 'Galopper', d: `Galopp i ${Math.round((u.galopp5 || 0) * 5)} av de fem senaste.` };
    case 'erfarenhet': return { t: `${u.n_starter} starter senaste året`, d: upp ? 'Färre starter än fältet. Hästar som tävlat mindre vinner oftare än oddset säger.' : 'Fler starter än fältet. Flitigt startande hästar vinner mer sällan än oddset säger.' };
    case 'pengar': return { t: upp ? 'Har tjänat bra' : 'Har tjänat lite', d: 'Prispengar per start senaste året jämfört med fältet.' };
    case 'kusk': return { t: u.ny_kusk ? 'Ny kusk' : 'Samma kusk', d: u.ny_kusk ? 'Annan kusk än senast. Sådana byten slår något sämre än oddset säger.' : 'Samma kusk som senast.' };
    case 'klass': return { t: upp ? 'Ner i klass' : 'Upp i klass', d: upp ? 'Möter lägre klass än den brukar.' : 'Möter högre klass än den brukar.' };
  }
  return { t: g, d: '' };
}
// Förklaring per häst: de faktorer som flyttar chansen mest, och oddsets egen chans att jämföra med
export function forklaringILoppet(lista) {
  if (lista.length < 2 || lista.some((x) => !(Number(x.odds) > 1)) || utanRiktigaOdds(lista)) return null;
  const inv = lista.reduce((t, x) => t + 1 / Number(x.odds), 0);
  const km = lista.map((x) => kmBast5(x.hist, x.idag.startmetod));
  const finns = km.filter((x) => x != null).sort((a, b) => a - b);
  const mitt = finns.length ? finns[Math.floor(finns.length / 2)] : null;
  const U = lista.map((x, i) => uppgifter({ hist: x.hist, idag: x.idag, oddsAndel: (1 / Number(x.odds)) / inv, kmRel: mitt != null && km[i] != null ? Math.round((mitt - km[i]) * 10) / 10 : null, antal: lista.length, kuskStat: x.kuskStat, sparStat: x.sparStat }));
  const B = U.map(bidrag);
  const grupper = Object.keys(GRUPPER);
  const snitt = Object.fromEntries(grupper.map((g) => [g, B.reduce((t, b) => t + (b[g] || 0), 0) / B.length]));
  return lista.map((x, i) => {
    const oddsAndel = (1 / Number(x.odds)) / inv;
    const rader = grupper.map((g) => ({ g, f: Math.exp((B[i][g] || 0) - snitt[g]) }))
      .filter((r) => Math.abs(Math.log(r.f)) >= 0.04)
      .sort((a, b) => Math.abs(Math.log(b.f)) - Math.abs(Math.log(a.f))).slice(0, 5)
      .map((r) => ({ ...r, f: Math.round(r.f * 100) / 100, ...rad(r.g, U[i], r.f, { idag: x.idag, oddsAndel, odds: Number(x.odds) }) }));
    return { oddsChans: 1 / Number(x.odds), rader };
  });
}

// Benter-blend: blanda modellens chans med marknadens implied probability.
// lambda = andel modell (0.65 = 65 % modell, 35 % marknad).
export function benterBlend(modellChans, odds, lambda = 0.65) {
  if (!(modellChans > 0 && odds > 1)) return modellChans;
  const marknad = 1 / odds;
  // Log-odds blandning
  const mLog = Math.log(modellChans / (1 - modellChans));
  const kLog = Math.log(marknad / (1 - marknad));
  const blandad = lambda * mLog + (1 - lambda) * kLog;
  const p = 1 / (1 + Math.exp(-blandad));
  return Math.max(0.001, Math.min(0.999, p));
}

// Applicera blend på ett helt lopp och normalisera så att summan blir 1.
export function benterBlendLopp(chanser, oddsLista, lambda = 0.65) {
  const blandade = chanser.map((c, i) => benterBlend(c, oddsLista[i], lambda));
  const sum = blandade.reduce((a, b) => a + b, 0);
  return blandade.map(p => p / sum);
}

// Halv Kelly med tak. Returnerar andel av bankrullen (0–0.05).
export function kellyInsats(chans, odds, fraktion = 0.5, tak = 0.05) {
  if (!(chans > 0 && chans < 1 && odds > 1)) return 0;
  const b = odds - 1;
  const q = 1 - chans;
  const f = (b * chans - q) / b;
  return Math.max(0, Math.min(tak, f * fraktion));
}

// Edge: modellens chans × odds − 1. Positiv = undervärderad.
export function edge(chans, odds) {
  if (!(chans > 0 && odds > 1)) return null;
  return chans * odds - 1;
}

// Enkelt systemförslag utifrån chans + edge.
// Returnerar { spikar: [nr], garderingar: [[nr, ...]] } per avdelning.
export function systemForslag(lopp, maxSpikar = 2, minChansSpik = 0.28, minEdgeGard = 0.08) {
  return lopp.map(avd => {
    const medEdge = avd.filter(h => h.chans != null && h.edge != null);
    const sorterade = [...medEdge].sort((a, b) => (b.chans || 0) - (a.chans || 0));
    const spik = sorterade.find(h => h.chans >= minChansSpik && (h.edge || 0) > 0);
    const gard = sorterade.filter(h => h !== spik && (h.edge || 0) >= minEdgeGard).slice(0, 4);
    return {
      spik: spik?.nr || null,
      garderingar: gard.map(h => h.nr)
    };
  });
}
