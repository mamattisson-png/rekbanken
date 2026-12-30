// Reducering av ett system: går igenom alla rader i det fulla systemet och behåller de som klarar villkoren.
// per: en lista per avdelning med hästar { nr, g ('A'|'B'|'C'|''), p (din %), spelad (spelprocent), exp (tippad av experterna), utg (med i utgången) }
// villkor: { minA, maxC, spelMin, spelMax, minExp, utgang, felsteg }  (null/false = av)
export const MAX_FULLT = 300000; // större fulla system räknas inte igenom i webbläsaren

export function reducera(per, villkor) {
  const n = per.reduce((t, x) => t * Math.max(1, x.length), 1);
  if (!per.length || per.some((x) => !x.length)) return { fel: 'Välj minst en häst i varje avdelning.' };
  if (n > MAX_FULLT) return { fel: `Det fulla systemet har ${n.toLocaleString('sv-SE')} rader. Ta bort några hästar först (högst ${MAX_FULLT.toLocaleString('sv-SE')}).` };
  const { minA, maxC, spelMin, spelMax, minExp, utgang, felsteg = 0 } = villkor;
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
    let a = 0, c = 0, spel = 0, pr = 1, ex = 0, ut = 0;
    for (let i = 0; i < per.length; i++) {
      const h = per[i][idx[i]];
      if (h.g === 'A') a++; else if (h.g === 'C') c++;
      if (h.exp) ex++; if (h.utg) ut++;
      spel += h.spelad || 0; pr *= chans[i][idx[i]];
    }
    let brott = 0;
    if (minA != null && a < minA) brott++;
    if (maxC != null && c > maxC) brott++;
    if (spelMin != null && spel < spelMin) brott++;
    if (spelMax != null && spel > spelMax) brott++;
    if (minExp != null && ex < minExp) brott++;
    if (utgang && ut < 1) brott++;
    chansAlla += pr;
    if (brott <= felsteg) { rader.push(idx.map((j, i) => per[i][j].nr)); chansKvar += pr; }
    for (let i = per.length - 1; i >= 0; i--) { idx[i]++; if (idx[i] < per[i].length) break; idx[i] = 0; }
  }
  return { rader, fullt: n, andelChans: chansAlla > 0 ? chansKvar / chansAlla : null, chansKvar, egna };
}
