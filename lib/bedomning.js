// Samlad bedömning av hästens chans i dagens lopp. Regler, ingen AI: form, villkoren idag (från analysera),
// klass, odds och det senaste betyget i en egen rek ger poäng som blir ett läge på en femgradig skala.
import { bokstav as bokstavFor } from '@/lib/rek';
const topp = (s) => s.plats && s.plats <= 3;
const gal = (s) => s.galopp || s.res === 'galopp';

export const LAGEN = ['Liten chans', 'Outsider', 'Kan ta en pallplats', 'Vinstchans', 'Favorit'];
// Ungefärlig vinstchans per läge, bara för att jämföra med spelarnas procent
const CHANS = [3, 7, 13, 25, 40];

const kortStat = (stat) => String(stat || '').split(' · ')[0];
const liten = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const plTxt = (s) => (s.plats ? s.plats + ':a' : gal(s) ? 'galopp' : 'utanför pris');

export function bedom({ a, idag, reks, namn }) {
  if (!a || !idag) return null;
  const alla = a.alla || [];
  const sen3 = alla.slice(0, 3), sen4 = alla.slice(0, 4);
  const t3 = sen3.filter(topp).length, v3 = sen3.filter((s) => s.plats === 1).length, g3 = sen3.filter(gal).length;
  const formSvag = !sen4.some(topp);
  const tvaRaka = sen3.length >= 2 && topp(sen3[0]) && topp(sen3[1]);

  let p = 0;
  const forL = [], emotL = [];
  // Form
  p += t3 * 1 + v3 * 0.5 - g3 * 0.5 - (formSvag ? 1 : 0);
  if (tvaRaka) forL.push({ t: 'Formen', d: `${plTxt(sen3[0])} och ${plTxt(sen3[1])} i de två senaste`, vikt: 2 });
  else if (t3 >= 2) forL.push({ t: 'Formen', d: `topp 3 i ${t3} av de tre senaste`, vikt: 2 });
  if (formSvag && sen4.length >= 3) emotL.push({ t: 'Formen', d: `inte topp 3 i de ${sen4.length} senaste`, vikt: 2 });
  else if (g3 >= 2) emotL.push({ t: 'Galopper', d: `galopp i ${g3} av de tre senaste`, vikt: 2 });

  // Villkoren idag
  const gyn = a.gynnar.slice(0, 2), mis = a.missgynnar.slice(0, 2);
  p += gyn.length - mis.length;
  gyn.forEach((r) => forL.push({ t: r.etikettText, d: kortStat(r.stat), vikt: 1.5 }));
  mis.forEach((r) => emotL.push({ t: r.galopprisk ? r.etikettText + ' (galopprisk)' : r.etikettText, d: kortStat(r.stat), vikt: 1.5 }));

  // Klass
  if (a.klass) {
    const upp = a.klass.rubrik === 'Upp i klass';
    if (a.klass.riktning === 'plus') { p += 0.5; forL.push({ t: a.klass.rubrik, d: upp ? 'har gått bra i den klassen förut' : 'möter sämre hästar än senast', vikt: 1 }); }
    if (a.klass.riktning === 'minus') { p -= 1; emotL.push({ t: a.klass.rubrik, d: upp ? 'möter bättre hästar än den har gjort förut' : 'har gått sämre i den klassen', vikt: 1.2 }); }
  }

  // Hela årets facit
  const andel = a.antal ? a.topp3Alla / a.antal : 0;
  if (a.antal >= 5 && andel >= 0.5) p += 1;
  if (a.antal >= 5 && andel <= 0.15) p -= 1;

  // Oddset: spelarnas samlade bild
  const o = Number(idag.odds) || null;
  if (o) p += o <= 3 ? 2 : o <= 6 ? 1 : o <= 12 ? 0 : o <= 25 ? -1 : -2;

  // Senaste egna rek med betyg (de senaste två månaderna)
  const grans = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const rek = (reks || []).filter((r) => !r.forfattare && r.rating && (r.race_date || '') >= grans).sort((x, y) => String(y.race_date).localeCompare(String(x.race_date)))[0];
  const bokstav = rek ? bokstavFor(rek.rating) : null;
  if (bokstav === 'A') { p += 1; forL.push({ t: 'Din rek', d: 'A senast', vikt: 1 }); }
  if (bokstav === 'C') { p -= 1; emotL.push({ t: 'Din rek', d: 'C senast', vikt: 1 }); }

  const niva = p <= -2 ? 0 : p < 0 ? 1 : p < 2 ? 2 : p < 4 ? 3 : 4;

  // Spelarnas procent mot läget
  let varde = null;
  const sp = idag.spelprocent;
  if (sp != null) {
    const v = CHANS[niva];
    varde = sp < v * 0.6 ? 'under' : sp > v * 1.6 ? 'over' : 'lagom';
  }

  // Texten
  const meningar = [];
  const start = `${namn || 'Hästen'} har ${a.topp3Alla === 0 ? 'ingen topp 3-placering' : a.topp3Alla === 1 ? 'en topp 3-placering' : `${a.topp3Alla} topp 3-placeringar`} på ${a.antal} starter senaste året`;
  if (tvaRaka) meningar.push(`${start} och har sin bästa form just nu, med ${plTxt(sen3[0])} och ${plTxt(sen3[1])} senast.`);
  else if (formSvag && sen4.length >= 3) meningar.push(`${start}, men har inte varit topp 3 i de ${sen4.length} senaste.`);
  else meningar.push(start + '.');
  if (gyn[0]) meningar.push(gyn[0].k === 'kusk' ? `Med ${gyn[0].v} i sulkyn har det gått bra: ${kortStat(gyn[0].stat)}.` : `${gyn[0].etikettText} brukar passa: ${kortStat(gyn[0].stat)}.`);
  const vart = emotL.find((x) => x.t !== 'Formen');
  if (vart) meningar.push(vart.t === 'Upp i klass' ? 'Det stora frågetecknet är klassen: den möter bättre hästar än förut.' : `Det stora frågetecknet är ${liten(vart.t)} (${vart.d}).`);
  if (a.antal < 5) meningar.push(`Underlaget är tunt, bara ${a.antal} starter att gå på.`);

  const sortera = (l) => l.sort((x, y) => y.vikt - x.vikt).slice(0, 3);
  const nollRoll = a.neutral.map((r) => liten(r.etikettText.split(' · ')[0])).slice(0, 4);
  return { niva, ord: LAGEN[niva], text: meningar.join(' '), forL: sortera(forL), emotL: sortera(emotL), neutral: nollRoll, varde, spel: idag.spel, spelprocent: sp, odds: o };
}
