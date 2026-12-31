// Reducering av ett system: går igenom alla rader i det fulla systemet och behåller de som klarar villkoren.
// per: en lista per avdelning med hästar { nr, g ('A'|'B'|'C'|''), p (din %), spelad (spelprocent), exp (tippad av experterna), utg (med i utgången) }
// villkor: { minA, maxC, spelMin, spelMax, minExp, utgang, felsteg }  (null/false = av)
export const MAX_FULLT = 300000;
// Arkivet 2011–2023: hästar som oddset ger under 2 % vinner bara 0,7 gånger så ofta, 2–5 % 0,93 gånger.
// Vinstchanser justeras därför ner för skrällar innan värdet räknas, så att Mest värde inte jagar överspelade skrällar.
export const skrallKorr = (c) => (c < 2 ? c * 0.7 : c < 5 ? c * 0.93 : c); // större fulla system räknas inte igenom i webbläsaren

export function reducera(per, villkor) {
  const n = per.reduce((t, x) => t * Math.max(1, x.length), 1);
  if (!per.length || per.some((x) => !x.length)) return { fel: 'Välj minst en häst i varje avdelning.' };
  if (n > MAX_FULLT) return { fel: `Det fulla systemet har ${n.toLocaleString('sv-SE')} rader. Ta bort några hästar först (högst ${MAX_FULLT.toLocaleString('sv-SE')}).` };
  const { minA, maxC, spelMin, spelMax, minExp, utgang, poangMin, poangMax, minUtd, utdFaktor = 0.2, autoMal, autoAntal, felsteg = 0 } = villkor;
  const auto = autoMal && autoAntal > 0;
  const kandidater = [];
  let minUtdKvar = Infinity;
  // Vinstchans per häst: dina procent om alla avdelningar har det, annars spelprocenten
  const egna = per.every((x) => x.some((h) => h.p > 0));
  const chans = per.map((x) => {
    const v = x.map((h) => (egna ? h.p || 0 : h.spelad || 0));
    return v.map((y) => y / 100);
  });
  const rader = [];
  let chansKvar = 0, chansAlla = 0;
  const idx = per.map(() => 0);
  for (let r = 0; r < n; r++) {
    let a = 0, c = 0, spel = 0, pr = 1, ex = 0, ut = 0, po = 0, sp = 1, ac = 1, vr = 1;
    for (let i = 0; i < per.length; i++) {
      const h = per[i][idx[i]];
      if (h.g === 'A') a++; else if (h.g === 'C') c++;
      if (h.exp) ex++; if (h.utg) ut++;
      po += h.poang || 0; sp *= Math.max(h.spelad || 0, 0.5) / 100; ac *= Math.max(h.c ?? 0, 0.1) / 100;
      vr *= Math.min(3, Math.max(0.4, skrallKorr(h.c ?? 0) / Math.max(h.spelad || 0, 0.5)));
      spel += h.spelad || 0; pr *= chans[i][idx[i]];
    }
    let brott = 0;
    if (minA != null && a < minA) brott++;
    if (maxC != null && c > maxC) brott++;
    if (spelMin != null && spel < spelMin) brott++;
    if (spelMax != null && spel > spelMax) brott++;
    if (minExp != null && ex < minExp) brott++;
    if (utgang && ut < 1) brott++;
    if (poangMin != null && po < poangMin) brott++;
    if (poangMax != null && po > poangMax) brott++;
    // Ungefärlig utdelning för raden: radpriset gånger högsta vinstklassens andel, delat med andelen som spelar exakt den raden
    const utd = utdFaktor / sp;
    if (minUtd != null && utd < minUtd) brott++;
    chansAlla += pr;
    if (brott <= felsteg) {
      // Automatiskt: spara raden med poäng. Mest chans = radens sannolikhet. Mest värde = radens sannolikhet, lätt justerad mot
      // hur underspelad raden är i V-potten. Bakåttestet visade att ren värdejakt (chans delad med V-procent) gav hälften så många träffar.
      if (auto) kandidater.push({ rad: idx.map((j, i) => per[i][j].nr), poang: autoMal === 'varde' ? ac * Math.pow(vr, 0.3) : ac, pr, utd });
      else { rader.push(idx.map((j, i) => per[i][j].nr)); chansKvar += pr; if (utd < minUtdKvar) minUtdKvar = utd; }
    }
    for (let i = per.length - 1; i >= 0; i--) { idx[i]++; if (idx[i] < per[i].length) break; idx[i] = 0; }
  }
  if (auto) {
    kandidater.sort((x, y) => y.poang - x.poang);
    for (const k of kandidater.slice(0, autoAntal)) { rader.push(k.rad); chansKvar += k.pr; if (k.utd < minUtdKvar) minUtdKvar = k.utd; }
  }
  return { rader, fullt: n, andelChans: chansAlla > 0 ? chansKvar / chansAlla : null, chansKvar, egna, minUtd: Number.isFinite(minUtdKvar) ? minUtdKvar : null };
}

// Slår ihop rader till så få kuponger som möjligt. Varje kupong är en liten gardering (en mängd hästar per avdelning),
// och varje rad hamnar i exakt en kupong: inga rader saknas och ingen rad betalas två gånger.
export function slaIhop(rader) {
  if (!rader?.length) return [];
  const nyckel = (r) => r.join(',');
  const kvar = new Set(rader.map(nyckel));
  const ben = rader[0].length;
  const varden = Array.from({ length: ben }, (_, i) => [...new Set(rader.map((r) => r[i]))].sort((a, b) => a - b));
  // Alla rader i garderingen där ben i byts mot hästen v
  const skiva = (mangder, i, v) => {
    let ut = [[]];
    for (let j = 0; j < ben; j++) ut = ut.flatMap((p) => (j === i ? [v] : mangder[j]).map((x) => [...p, x]));
    return ut;
  };
  const kuponger = [];
  for (const rad of rader) {
    if (!kvar.has(nyckel(rad))) continue;
    const m = rad.map((v) => [v]);
    for (let varv = 0; varv < 2; varv++) {
      for (let i = 0; i < ben; i++) {
        for (const v of varden[i]) {
          if (m[i].includes(v)) continue;
          if (skiva(m, i, v).every((r) => kvar.has(nyckel(r)))) m[i].push(v);
        }
      }
    }
    let alla = [[]];
    for (let j = 0; j < ben; j++) alla = alla.flatMap((p) => m[j].map((x) => [...p, x]));
    for (const r of alla) kvar.delete(nyckel(r));
    kuponger.push(m.map((x) => [...x].sort((a, b) => a - b)));
  }
  return kuponger;
}
