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

// ————— Testdata för att träna en riktig modell —————
// En rad per häst och lopp, med uppgifter som bara bygger på det som var känt före loppet.
const sek = (t) => { const m = String(t || '').match(/^(\d)\.(\d{2}),(\d)/); return m ? +m[1] * 60 + +m[2] + +m[3] / 10 : null; };
const pts = (s) => (s.plats && s.plats < 9 ? s.plats : 9);
const barfota = (sk) => (sk ? (sk.fram === false ? 1 : 0) + (sk.bak === false ? 1 : 0) : null);
const dagMellan = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

// Räknar starter och segrar för en nyckel (kusk, tränare, spår) i ett tidsfönster före ett datum
function raknare(rader, nyckel) {
  const m = new Map();
  for (const r of rader) { const k = nyckel(r); if (!k || !r.res) continue; if (!m.has(k)) m.set(k, []); m.get(k).push([r.datum, r.plats === 1 ? 1 : 0]); }
  for (const l of m.values()) l.sort((a, b) => a[0].localeCompare(b[0]));
  const forsta = (l, d) => { let lo = 0, hi = l.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (l[mid][0] < d) lo = mid + 1; else hi = mid; } return lo; };
  return (k, datum, fran) => {
    const l = m.get(k); if (!l) return [0, 0];
    const a = fran ? forsta(l, fran) : 0, b = forsta(l, datum);
    let v = 0; for (let i = a; i < b; i++) v += l[i][1];
    return [b - a, v];
  };
}

// Arkivet i Neon har travdagarna före Supabase tre år (2011–2023)
const ARKIV_TILL = '2024-01-01';
async function franArkivet(fran, till) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const r = await fetch(`/api/arkiv/starter?fran=${fran}&till=${till}`, { headers: { Authorization: 'Bearer ' + (session?.access_token || '') } });
    const j = await r.json();
    if (!r.ok) return { data: null, error: { message: j.error || 'arkivet svarade ' + r.status } };
    return { data: j.starter, error: null };
  } catch (e) { return { data: null, error: { message: e.message } }; }
}

export async function exporteraTestdata(dagar, steg) {
  const testFran = dag(dagar);
  const ut = [];
  // Två veckor i taget: varje anrop blir litet och använder index på datum.
  // Tidigare hämtades allt som en lång sorterad lista, och de sista sidorna tog så lång tid att databasen avbröt dem.
  const plusDag = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const vant = (ms) => new Promise((r) => setTimeout(r, ms));
  const slut = dag(-1);
  for (let fran = dag(dagar + 365); fran <= slut; ) {
    // Perioden före ARKIV_TILL hämtas från arkivet i Neon, en vecka i taget, resten från Supabase
    const till = fran < ARKIV_TILL ? [plusDag(fran, 7), ARKIV_TILL].sort()[0] : plusDag(fran, 14);
    for (let i = 0; i < 100; i++) {
      let data, error;
      for (let f = 0; f < 5; f++) {
        if (fran < ARKIV_TILL) ({ data, error } = await franArkivet(fran, till));
        else ({ data, error } = await supabase.from('trav_starter').select('*').gte('datum', fran).lt('datum', till).eq('struken', false)
          .order('race_id', { ascending: true }).order('hast_id', { ascending: true }).range(i * 1000, i * 1000 + 999));
        if (!error) break;
        steg(`Anslutningen bröts, försöker igen (${f + 1} av 5) …`);
        await vant(2000 * (f + 1));
      }
      if (error) throw new Error('Hämtningen avbröts efter ' + ut.length.toLocaleString('sv-SE') + ' starter (' + error.message + '). Försök igen om en stund.');
      ut.push(...(data || []));
      steg(`Hämtar starter … ${ut.length.toLocaleString('sv-SE')}`);
      if (fran < ARKIV_TILL || !data || data.length < 1000) break;
    }
    fran = till;
  }
  ut.sort((x, y) => (x.datum < y.datum ? -1 : x.datum > y.datum ? 1 : x.race_id < y.race_id ? -1 : x.race_id > y.race_id ? 1 : 0));
  const rader = ut;
  // Tipsarna: hur många källor som nämnde hästen inför loppet, och hur många som kallade den spik eller skräll
  const tipsInfo = new Map();
  for (let i = 0; i < 300; i++) {
    const { data, error } = await supabase.from('tips_hastar').select('kalla, datum, hast_kort, roll, i_rubrik').gte('datum', dag(dagar)).order('id').range(i * 1000, i * 1000 + 999);
    if (error || !data) break;
    for (const t of data) {
      const k = t.hast_kort + '|' + t.datum;
      if (!tipsInfo.has(k)) tipsInfo.set(k, { kallor: new Set(), spik: new Set(), skrall: new Set(), emot: new Set(), rubrik: 0, hurbraSpik: 0, travpulsSpik: 0, travcashSpik: 0 });
      const x = tipsInfo.get(k);
      x.kallor.add(t.kalla);
      if (t.roll === 'spik') { x.spik.add(t.kalla); if (/hurbra/i.test(t.kalla)) x.hurbraSpik = 1; if (/travpuls/i.test(t.kalla)) x.travpulsSpik = 1; if (/travcash/i.test(t.kalla)) x.travcashSpik = 1; }
      if (t.roll === 'skrall') x.skrall.add(t.kalla);
      if (t.roll === 'emot') x.emot.add(t.kalla);
      if (t.i_rubrik) x.rubrik = 1;
    }
    steg(`Hämtar tipsen … ${tipsInfo.size.toLocaleString('sv-SE')}`);
    if (data.length < 1000) break;
  }
  const perHast = new Map();
  for (const r of rader) { if (!r.res) continue; if (!perHast.has(r.hast_kort)) perHast.set(r.hast_kort, []); perHast.get(r.hast_kort).push(r); }
  for (const l of perHast.values()) l.sort((a, b) => b.datum.localeCompare(a.datum));
  const kusk = raknare(rader, (r) => r.kusk), tranare = raknare(rader, (r) => r.tranare), spar = raknare(rader, (r) => r.bana && r.startmetod && r.spar ? r.bana + '|' + r.startmetod + '|' + r.spar : null);
  const perLopp = new Map();
  for (const r of rader) { if (r.datum < testFran || r.datum >= dag(0) || !r.res) continue; if (!perLopp.has(r.race_id)) perLopp.set(r.race_id, []); perLopp.get(r.race_id).push(r); }

  // Vädret vid varje lopp: ett anrop per bana för hela perioden
  const vader = new Map();
  const banPeriod = new Map();
  for (const hs of perLopp.values()) { const h = hs[0]; if (!h.bana) continue; const p = banPeriod.get(h.bana) || [h.datum, h.datum]; banPeriod.set(h.bana, [h.datum < p[0] ? h.datum : p[0], h.datum > p[1] ? h.datum : p[1]]); }
  let nb = 0;
  for (const [bana, [fran, till]] of banPeriod) {
    steg(`Hämtar väder … bana ${++nb} av ${banPeriod.size}`);
    try {
      const r = await fetch(`/api/vader/historik?bana=${encodeURIComponent(bana)}&fran=${fran}&till=${till}`);
      const d = r.ok ? (await r.json()).dagar || {} : {};
      for (const [dt, v] of Object.entries(d)) vader.set(bana + '|' + dt, v);
    } catch (e) {}
  }
  const igar = (d) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); };
  const vaderFor = (bana, d) => {
    const v = vader.get(bana + '|' + d), vi = vader.get(bana + '|' + igar(d));
    return { regn_dag: v?.regn ?? '', regn_igar: vi?.regn ?? '', sno_dag: v?.sno ?? '', temp_dag: v?.temp ?? '', temp_min: v?.tmin ?? '', vind_max: v?.vind ?? '' };
  };

  const KOL = ['race_id', 'datum', 'bana', 'distans', 'startmetod', 'antal', 'spar', 'tillagg', 'odds', 'odds_andel', 'spelprocent', 'spel', 'plats', 'vann', 'topp3',
    'd_form', 'd_villkor', 'd_klass', 'd_facit', 'd_odds',
    'n_starter', 'topp3_andel', 'vinst_andel', 'snitt_plac5', 'galopp5', 'dagar_sedan', 'senaste_plac',
    'km_senast', 'km_bast5', 'km_bast5_rel', 'barfota_idag', 'barfota_senast', 'barfota_byte',
    'kusk_n60', 'kusk_v60', 'tranare_n60', 'tranare_v60', 'ny_kusk', 'spar_n', 'spar_v',
    'pengar_per_start', 'alder', 'kon', 'klass_max', 'klass_snitt_tidigare',
    'tips_kallor', 'tips_spik', 'tips_skrall', 'tips_emot', 'tips_rubrik', 'spik_hurbra', 'spik_travpuls', 'spik_travcash',
    'regn_dag', 'regn_igar', 'sno_dag', 'temp_dag', 'temp_min', 'vind_max'];
  const csv = [KOL.join(';')];
  let i = 0;
  for (const [id, hastar] of perLopp) {
    if (++i % 50 === 0) { steg(`Räknar fram uppgifterna … lopp ${i} av ${perLopp.size}`); await vila(); }
    if (hastar.length < 5 || hastar.filter((h) => h.plats === 1).length !== 1 || hastar.some((h) => !(Number(h.odds) > 1))) continue;
    const invSum = hastar.reduce((t, h) => t + 1 / Number(h.odds), 0);
    const rows = hastar.map((h) => {
      const d = h.datum;
      const hist = (perHast.get(h.hast_kort) || []).filter((s) => s.datum < d);
      const idag = { datum: d, bana: h.bana, distans: h.distans, startmetod: h.startmetod, spar: h.spar, tillagg: h.tillagg, kusk: h.kusk, tranare: h.tranare,
        skor: h.skor, vagn: h.vagn, underlag: h.underlag, klass_max: h.klass_max, odds: Number(h.odds) };
      const a = analysera(hist, idag);
      const delar = a ? bedom({ a, idag, namn: '', v: VIKTER_STANDARD })?.delar || {} : { odds: oddsDel(idag.odds) };
      const sen5 = hist.slice(0, 5);
      const kmSamma = sen5.filter((s) => s.startmetod === h.startmetod).map((s) => sek(s.km_tid)).filter(Boolean);
      const fran60 = new Date(new Date(d) - 60 * 864e5).toISOString().slice(0, 10);
      const [kn, kv] = kusk(h.kusk, d, fran60), [tn, tv] = tranare(h.tranare, d, fran60);
      const [sn, sv] = h.bana && h.startmetod && h.spar ? spar(h.bana + '|' + h.startmetod + '|' + h.spar, d) : [0, 0];
      const klasser = hist.map((s) => s.klass_max).filter((x) => x != null);
      return {
        race_id: id, datum: d, bana: h.bana, distans: h.distans, startmetod: h.startmetod, antal: hastar.length, spar: h.spar, tillagg: h.tillagg ?? 0,
        odds: Number(h.odds), odds_andel: (1 / Number(h.odds)) / invSum, spelprocent: h.spelprocent ?? '', spel: h.spel ?? '', plats: h.plats ?? '', vann: h.plats === 1 ? 1 : 0, topp3: h.plats && h.plats <= 3 ? 1 : 0,
        d_form: delar.form || 0, d_villkor: delar.villkor || 0, d_klass: delar.klass || 0, d_facit: delar.facit || 0, d_odds: delar.odds || 0,
        n_starter: hist.length, topp3_andel: hist.length ? hist.filter((s) => s.plats && s.plats <= 3).length / hist.length : '',
        vinst_andel: hist.length ? hist.filter((s) => s.plats === 1).length / hist.length : '',
        snitt_plac5: sen5.length ? sen5.reduce((t, s) => t + pts(s), 0) / sen5.length : '', galopp5: sen5.length ? sen5.filter((s) => s.galopp || s.res === 'galopp').length / sen5.length : '',
        dagar_sedan: hist[0] ? dagMellan(hist[0].datum, d) : '', senaste_plac: hist[0] ? pts(hist[0]) : '',
        km_senast: hist[0] ? sek(hist[0].km_tid) ?? '' : '', km_bast5: kmSamma.length ? Math.min(...kmSamma) : '', km_bast5_rel: '',
        barfota_idag: barfota(h.skor) ?? '', barfota_senast: hist[0] ? barfota(hist[0].skor) ?? '' : '',
        barfota_byte: hist[0] && barfota(h.skor) != null && barfota(hist[0].skor) != null ? barfota(h.skor) - barfota(hist[0].skor) : '',
        kusk_n60: kn, kusk_v60: kn ? kv / kn : '', tranare_n60: tn, tranare_v60: tn ? tv / tn : '', ny_kusk: hist[0] ? (hist[0].kusk !== h.kusk ? 1 : 0) : '',
        spar_n: sn, spar_v: sn ? sv / sn : '',
        pengar_per_start: hist.length ? hist.reduce((t, s) => t + (Number(s.prispengar) || 0), 0) / hist.length : '',
        alder: h.alder ?? '', kon: h.kon ?? '', klass_max: h.klass_max ?? '', klass_snitt_tidigare: klasser.length ? klasser.reduce((t, x) => t + x, 0) / klasser.length : '',
        ...vaderFor(h.bana, d),
        ...(() => { const x = tipsInfo.get(h.hast_kort + '|' + d); return { tips_kallor: x ? x.kallor.size : 0, tips_spik: x ? x.spik.size : 0, tips_skrall: x ? x.skrall.size : 0, tips_emot: x ? x.emot.size : 0, tips_rubrik: x ? x.rubrik : 0, spik_hurbra: x ? x.hurbraSpik : 0, spik_travpuls: x ? x.travpulsSpik : 0, spik_travcash: x ? x.travcashSpik : 0 }; })()
      };
    });
    // Km-tid mot de andra i loppet: hur många sekunder per km snabbare än loppets mitt
    const km = rows.map((r) => r.km_bast5).filter((x) => x !== '').sort((a, b) => a - b);
    const mitt = km.length ? km[Math.floor(km.length / 2)] : null;
    for (const r of rows) {
      if (mitt != null && r.km_bast5 !== '') r.km_bast5_rel = Math.round((mitt - r.km_bast5) * 10) / 10;
      csv.push(KOL.map((k) => { const v = r[k]; return typeof v === 'number' ? String(Math.round(v * 10000) / 10000) : String(v ?? '').replace(/;/g, ','); }).join(';'));
    }
  }
  return { csv: csv.join('\n'), rader: csv.length - 1 };
}

// Testa modellen på lopp som körts efter att den tränades. Modellen har aldrig sett dem, så det är ett ärligt test.
// Jämför med att spela favoriten. Hämtar loppen från travdatabasen och hästarnas tidigare starter.
export async function testaNyaLopp(steg) {
  const { chanserILoppet, arVardespel, MODELL } = await import('./modell');
  const fran = new Date(new Date(MODELL.till + 'T12:00:00Z').getTime() + 864e5).toISOString().slice(0, 10);
  const idagDatum = dag(0);
  if (fran >= idagDatum) return { fran, lopp: 0 };
  const test = [];
  for (let i = 0; i < 1000; i++) {
    const { data, error } = await supabase.from('trav_starter').select('*').gte('datum', fran).lt('datum', idagDatum).eq('struken', false)
      .order('race_id', { ascending: true }).order('hast_kort', { ascending: true }).range(i * 1000, i * 1000 + 999);
    if (error) throw new Error(error.message);
    test.push(...(data || []));
    steg(`Hämtar loppen … ${test.length.toLocaleString('sv-SE')} starter`);
    if (!data || data.length < 1000) break;
  }
  // Hästarnas tidigare starter, ett år bakåt
  const kort = [...new Set(test.map((r) => r.hast_kort))];
  const hist = new Map();
  const histFran = new Date(new Date(fran).getTime() - 400 * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < kort.length; i += 50) {
    steg(`Hämtar hästarnas tidigare starter … ${Math.min(i + 50, kort.length)} av ${kort.length} hästar`);
    for (let s = 0; s < 20; s++) {
      const { data, error } = await supabase.from('trav_starter').select('*').in('hast_kort', kort.slice(i, i + 50)).gte('datum', histFran).lt('datum', idagDatum)
        .order('race_id', { ascending: true }).order('hast_kort', { ascending: true }).range(s * 1000, s * 1000 + 999);
      if (error) throw new Error(error.message);
      for (const r of data || []) { if (!r.res) continue; if (!hist.has(r.hast_kort)) hist.set(r.hast_kort, []); hist.get(r.hast_kort).push(r); }
      if (!data || data.length < 1000) break;
    }
  }
  for (const l of hist.values()) l.sort((a, b) => b.datum.localeCompare(a.datum));
  const perLopp = new Map();
  for (const r of test) { if (!r.res) continue; if (!perLopp.has(r.race_id)) perLopp.set(r.race_id, []); perLopp.get(r.race_id).push(r); }
  const tom = () => ({ antal: 0, vinst: 0, tillbaka: 0 });
  const fav = tom(), stat = tom(), varde = tom();
  let lopp = 0, sista = fran;
  for (const hastar of perLopp.values()) {
    if (hastar.length < 5 || hastar.filter((h) => h.plats === 1).length !== 1 || hastar.some((h) => !(Number(h.odds) > 1))) continue;
    const d = hastar[0].datum;
    const ch = chanserILoppet(hastar.map((h) => ({
      hist: (hist.get(h.hast_kort) || []).filter((s) => s.datum < d),
      idag: { datum: d, bana: h.bana, distans: h.distans, startmetod: h.startmetod, spar: h.spar, tillagg: h.tillagg, kusk: h.kusk, tranare: h.tranare, skor: h.skor, vagn: h.vagn, underlag: h.underlag, klass_max: h.klass_max, alder: h.alder, spelprocent: h.spelprocent },
      odds: Number(h.odds)
    })));
    if (!ch) continue;
    lopp++; if (d > sista) sista = d;
    const spela = (g, h) => { g.antal++; if (h.plats === 1) { g.vinst++; g.tillbaka += Number(h.odds); } };
    spela(fav, hastar.reduce((a, b) => (Number(b.odds) < Number(a.odds) ? b : a)));
    let bast = 0; ch.forEach((c, i) => { if (c.chans > ch[bast].chans) bast = i; });
    spela(stat, hastar[bast]);
    hastar.forEach((h, i) => { if (arVardespel(ch[i].chans, h.odds)) spela(varde, h); });
  }
  return { fran, till: sista, lopp, fav, stat, varde };
}
