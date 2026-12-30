// Samlad bedömning av hästens chans i dagens lopp. Regler, ingen AI: form, villkoren idag (från analysera),
// klass, årets facit och oddset ger poäng som blir ett läge på en femgradig skala.
// Egna rekar räknas medvetet inte in: bedömningen ska vara helt fristående från dem.
const topp = (s) => s.plats && s.plats <= 3;
const gal = (s) => s.galopp || s.res === 'galopp';

// Galopprad: hästen har galopperat ofta på sistone. Visar vad som är ändrat i dag mot senaste starten
// (skor, vagn, kusk, tränare), eftersom stallet ofta försöker lösa galopperna med sådant. Påverkar inte poängen.
const skoTxt = (k) => (k ? `${k.fram === false ? 'barfota' : 'skor'} fram, ${k.bak === false ? 'barfota' : 'skor'} bak` : null);
export function galoppRad(alla, idag) {
  const sen = (alla || []).slice(0, 5);
  const g = sen.filter(gal).length;
  if (sen.length < 2 || g < 2) return null;
  const forra = sen[0], byten = [];
  if (idag?.skor && forra?.skor) {
    const f = (k) => k?.fram === false, b = (k) => k?.bak === false;
    if (f(idag.skor) !== f(forra.skor) || b(idag.skor) !== b(forra.skor)) byten.push(f(idag.skor) || b(idag.skor) ? (f(idag.skor) && b(idag.skor) ? 'barfota runt om' : 'barfota ' + (f(idag.skor) ? 'fram' : 'bak')) : 'skor runt om');
  }
  if (idag?.vagn && forra?.vagn && idag.vagn !== forra.vagn) byten.push(`${String(idag.vagn).toLowerCase()} vagn`);
  if (idag?.kusk && forra?.kusk && idag.kusk !== forra.kusk) byten.push(`ny kusk (${idag.kusk})`);
  if (idag?.tranare && forra?.tranare && idag.tranare !== forra.tranare) byten.push(`ny tränare (${idag.tranare})`);
  return {
    t: `Galopp i ${g} av ${sen.length} senaste`,
    d: byten.length ? `I dag med ${byten.join(', ')}. Stallet har ändrat något sedan senast.` : 'Samma skor, vagn, kusk och tränare som senast.',
    andrat: byten.length > 0
  };
}

export const LAGEN = ['Liten chans', 'Outsider', 'Kan ta en pallplats', 'Vinstchans', 'Favorit'];
// Ungefärlig vinstchans per läge, bara för att jämföra med spelarnas procent
const CHANS = [3, 7, 13, 25, 40];

const kortStat = (stat) => String(stat || '').split(' · ')[0];
const liten = (t) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
import { placering } from './forutsattningar';
const plTxt = (s) => (s.plats ? s.plats + (s.plats <= 2 ? ':a' : ':e') : gal(s) ? 'galopp' : 'utanför pris');

// Hur mycket varje del väger i poängen. Kan trimmas med testsidan under Uppföljning.
export const VIKTER_STANDARD = { form: 1, villkor: 1, klass: 1, facit: 1, odds: 1 };
export function vikter() {
  // Vikterna från den gamla testsidan används inte längre: analysen bygger nu på modellen i modell.js
  try { localStorage.removeItem('bed-vikter'); } catch (e) {}
  return VIKTER_STANDARD;
}
export const viktad = (delar, v) => Object.keys(VIKTER_STANDARD).reduce((t, k) => t + (delar[k] || 0) * v[k], 0);

export function bedom({ a, idag, namn, v: vIn }) {
  if (!a || !idag) return null;
  const alla = a.alla || [];
  const sen3 = alla.slice(0, 3), sen4 = alla.slice(0, 4);
  const t3 = sen3.filter(topp).length, v3 = sen3.filter((s) => s.plats === 1).length, g3 = sen3.filter(gal).length;
  const formSvag = !sen4.some(topp);
  const tvaRaka = sen3.length >= 2 && topp(sen3[0]) && topp(sen3[1]);

  let p = 0;
  const delar = {};
  const forL = [], emotL = [];
  // Form
  delar.form = t3 * 1 + v3 * 0.5 - g3 * 0.5 - (formSvag ? 1 : 0);
  p += delar.form;
  if (tvaRaka) forL.push({ t: 'Formen', d: `${plTxt(sen3[0])} och ${plTxt(sen3[1])} i de två senaste`, br: sen3.map(placering), vikt: 2 });
  else if (t3 >= 2) forL.push({ t: 'Formen', d: `topp 3 i ${t3} av de tre senaste`, br: sen3.map(placering), vikt: 2 });
  if (formSvag && sen4.length >= 3) emotL.push({ t: 'Formen', d: `inte topp 3 i de ${sen4.length} senaste`, br: sen4.map(placering), vikt: 2 });
  else if (g3 >= 2) emotL.push({ t: 'Galopper', d: `galopp i ${g3} av de tre senaste`, br: sen3.map(placering), vikt: 2 });

  // Villkoren idag
  const gyn = a.gynnar.slice(0, 2), mis = a.missgynnar.slice(0, 2);
  delar.villkor = gyn.length - mis.length;
  p += delar.villkor;
  gyn.forEach((r) => forL.push({ t: r.etikettText, d: kortStat(r.stat), br: r.chips, vikt: 1.5 }));
  mis.forEach((r) => emotL.push({ t: r.galopprisk ? r.etikettText + ' (galopprisk)' : r.etikettText, d: kortStat(r.stat), br: r.chips, vikt: 1.5 }));

  // Klass
  if (a.klass) {
    const upp = a.klass.rubrik === 'Upp i klass';
    if (a.klass.riktning === 'plus') { p += 0.5; delar.klass = 0.5; forL.push({ t: a.klass.rubrik, br: a.klass.chips, d: upp ? 'har gått bra i den klassen förut' : 'möter sämre hästar än senast', vikt: 1 }); }
    if (a.klass.riktning === 'minus') { p -= 1; delar.klass = -1; emotL.push({ t: a.klass.rubrik, br: a.klass.chips, d: upp ? 'möter bättre hästar än den har gjort förut' : 'har gått sämre i den klassen', vikt: 1.2 }); }
  }

  // Hela årets facit
  const andel = a.antal ? a.topp3Alla / a.antal : 0;
  delar.facit = a.antal >= 5 && andel >= 0.5 ? 1 : a.antal >= 5 && andel <= 0.15 ? -1 : 0;
  p += delar.facit;

  // Oddset: spelarnas samlade bild
  const o = Number(idag.odds) || null;
  delar.odds = o ? (o <= 3 ? 2 : o <= 6 ? 1 : o <= 12 ? 0 : o <= 25 ? -1 : -2) : 0;
  p += delar.odds;

  p = viktad(delar, vIn || vikter());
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
  // Skrällarmet sätts först när hästen jämförts med de andra i loppet (iLoppet)
  const skrall = false;
  // Nyckeltal att visa i stället för löptext: starter och topp 3 senaste året, segrar och de tre senaste placeringarna
  const nyckel = { starter: a.antal, topp3: a.topp3Alla, segrar: alla.filter((x) => x.plats === 1).length, senast: sen3.map(plTxt) };
  const galopp = galoppRad(alla, idag);
  return { galopp, nyckel, nivaFri: niva, niva, poang: Math.round(p * 10) / 10, delar, skrall, ord: LAGEN[niva], text: meningar.join(' '), forL: sortera(forL), emotL: sortera(emotL), neutral: nollRoll, varde, spel: idag.spel, spelprocent: sp, odds: o };
}

// Jämför hästarna i samma lopp med varandra. Bara en häst kan vinna, så läget får ett tak efter platsen
// i loppet: bäst poäng kan bli Favorit, plats 2–3 högst Vinstchans, resten högst Kan ta en pallplats.
// En häst blir aldrig bättre än sitt eget läge. Skrällarm: högst ett per lopp, bara för en av de två bästa
// och bara om den är spelad under 5 % och har minst Vinstchans.
const TAK = (plats) => (plats === 0 ? 4 : plats <= 2 ? 3 : 2);
export function iLoppet(lista) {
  const ordn = lista.filter((x) => x && x.poang != null).sort((x, y) => y.poang - x.poang);
  let larm = false;
  return new Map(ordn.map((x, plats) => {
    const fri = x.nivaFri ?? x.niva;
    const niva = Math.min(fri, TAK(plats));
    const sp = x.spelprocent != null ? Number(x.spelprocent) : null;
    // Skrällarmet är ersatt av Värdespel (se modell.js)
    const skrall = false;
    const v = CHANS[niva];
    const varde = sp == null ? null : sp < v * 0.6 ? 'under' : sp > v * 1.6 ? 'over' : 'lagom';
    return [x, { niva, ord: LAGEN[niva], skrall, varde, plats: plats + 1, antal: ordn.length }];
  }));
}

// Omgång sparar hästens läge i loppet så att hästkortet visar samma sak
export function sparaILoppet(kort, datum, l) { try { localStorage.setItem('bed-lopp:' + kort + ':' + datum, JSON.stringify(l)); } catch (e) {} }
export function hamtaILoppet(kort, datum) { try { return JSON.parse(localStorage.getItem('bed-lopp:' + kort + ':' + datum) || 'null'); } catch (e) { return null; } }

// Svensk ordningsform: 1:a, 2:a, 3:e …
export const ordning = (n) => n + (n % 10 === 1 || n % 10 === 2 ? ':a' : ':e');
