// Dagens förutsättningar för en häst: vilka av dagens villkor som brukar gynna eller missgynna den,
// och vad som är nytt jämfört med de senaste starterna. Bygger på hästens starter i travdatabasen.
import { underlagText } from '@/lib/travstat';

const kr = (n) => Number(n).toLocaleString('sv-SE') + ' kr';
const norm = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const placering = (s) => (s.plats ? s.plats : s.galopp || s.res === 'galopp' ? 'g' : s.res === 'disk' ? 'd' : 0);
const topp = (s) => s.plats && s.plats <= 3;
const fyll = (s) => (s.galopp || s.res === 'galopp');

export const distGrupp = (d) => (!d ? null : d < 1900 ? 'Kort distans' : d >= 2500 ? 'Lång distans' : 'Medeldistans');
export function sparGrupp(spar, metod) {
  if (!spar) return null;
  if (metod === 'Volt') return spar <= 7 ? 'Framspår (volt)' : 'Bakspår (volt)';
  return spar <= 4 ? 'Innerspår 1–4' : spar <= 8 ? 'Ytterspår 5–8' : 'Bakspår';
}
export function skorText(sk) {
  if (!sk || (sk.fram == null && sk.bak == null)) return null;
  if (sk.fram === false && sk.bak === false) return 'Barfota runt om';
  if (sk.fram === false) return 'Barfota fram';
  if (sk.bak === false) return 'Barfota bak';
  return 'Skor runt om';
}
export const vaderText = (v) => (!v ? null : v.regn >= 1 ? 'Regn' : 'Uppehåll');
// Bara extrem temperatur räknas: vanliga plus- och minusgrader påverkar knappast en häst
export const kylaText = (v) => (!v || v.temp == null ? null : v.temp <= -5 ? 'Sträng kyla (−5° eller kallare)' : v.temp >= 25 ? 'Värme (25° eller varmare)' : 'Normal temperatur');

// Faktorerna. varde(start) ger villkoret som text; idag har samma fält som en start.
export const FAKTORER = [
  { k: 'kusk', namn: 'Kusk', varde: (s) => s.kusk || null, lika: (a, b) => norm(a) === norm(b), etikett: (v) => `${v} kör` },
  { k: 'tranare', namn: 'Tränare', varde: (s) => s.tranare || null, lika: (a, b) => norm(a) === norm(b), etikett: (v) => `Tränare ${v}`, baraNy: true },
  { k: 'metod', namn: 'Startmetod', varde: (s) => (s.startmetod ? s.startmetod + 'start' : null) },
  { k: 'dist', namn: 'Distans', varde: (s) => distGrupp(s.distans) },
  { k: 'spar', namn: 'Spår', varde: (s) => sparGrupp(s.spar, s.startmetod) },
  { k: 'tillagg', namn: 'Tillägg', varde: (s) => (s.distans ? (s.tillagg > 0 ? 'Med tillägg' : 'Utan tillägg') : null) },
  { k: 'bana', namn: 'Bana', varde: (s) => s.bana || null, etikett: (v) => `På ${v}` },
  { k: 'underlag', namn: 'Underlag', varde: (s) => underlagText(s.underlag) },
  { k: 'skor', namn: 'Skor', varde: (s) => skorText(s.skor) },
  { k: 'vagn', namn: 'Vagn', varde: (s) => (s.vagn ? (/vagn/i.test(s.vagn) ? s.vagn : s.vagn + ' vagn') : null) },
  { k: 'regn', namn: 'Väder', varde: (s) => vaderText(s.vader) },
  { k: 'kyla', namn: 'Temperatur', varde: (s) => kylaText(s.vader), dold: (v) => v === 'Normal temperatur' }
];

const statText = (m) => {
  const t = m.filter(topp).length, v = m.filter((s) => s.plats === 1).length;
  if (m.length === 1) return t ? `1 start, ${v ? 'vann' : `kom ${m[0].plats}:a`}` : '1 start, utanför topp 3';
  if (!t) return `${m.length} starter, aldrig topp 3`;
  if (t === m.length) return `topp 3 i alla ${m.length}`;
  return `topp 3 i ${t} av ${m.length}${v ? `, ${v} ${v === 1 ? 'seger' : 'segrar'}` : ''}`;
};

// starter: avslutade starter, nyast först. idag: dagens start (samma fält) eller null.
export function analysera(starter, idag) {
  // Dagens lopp räknas inte (det kan redan vara kört och ligga i databasen)
  const alla = (starter || []).filter((s) => s.res && s.res !== 'struken' && (!idag?.datum || s.datum < idag.datum)).sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
  if (alla.length < 2) return null;
  const snitt = alla.filter(topp).length / alla.length;
  const senaste = alla.slice(0, 4);
  const formSvag = !senaste.some(topp);
  const formBra = senaste.slice(0, 3).filter(topp).length >= 2;

  const rader = [];
  if (idag) {
    for (const f of FAKTORER) {
      const v = f.varde(idag);
      if (!v || f.dold?.(v)) continue;
      const lika = f.lika || ((a, b) => a === b);
      const med = alla.filter((s) => { const x = f.varde(s); return x && lika(x, v); });
      const kanda = alla.filter((s) => f.varde(s));
      const senast3 = alla.slice(0, 3).map((s) => f.varde(s)).filter(Boolean);
      const ny = senast3.length > 0 && !senast3.some((x) => lika(x, v));
      if (f.baraNy && !ny) continue;
      rader.push({ ...f, v, etikettText: f.etikett ? f.etikett(v) : v, med, kanda, ny, senast: senast3[0] });
    }
  }
  // Bedömning per rad: starterna med villkoret jämförs med starterna utan det,
  // både i andel topp 3 och i snittplacering (galopp och utanför pris räknas som 9:a)
  const pts = (s) => (s.plats && s.plats < 9 ? s.plats : 9);
  const snittP = (m) => m.reduce((x, s) => x + pts(s), 0) / m.length;
  const dec = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  for (const r of rader) {
    const n = r.med.length, t = r.med.filter(topp).length, g = r.med.filter(fyll).length;
    const utan = r.kanda.filter((s) => !r.med.includes(s));
    r.chips = r.med.slice(0, 8).map(placering);
    r.stat = n ? statText(r.med) : 'har inte startat så förut';
    r.dom = 'okand';
    if (n >= 2 && utan.length >= 2) {
      const a = t / n, b = utan.filter(topp).length / utan.length, pm = snittP(r.med), pu = snittP(utan);
      const battre = (a - b >= 0.2 && t >= 1) || pu - pm >= 1.5;
      const samre = (a < 0.5 && (b - a >= 0.2 || pm - pu >= 1.5)) || g / n >= 0.5;
      r.dom = battre && !samre ? 'gynnar' : samre && !battre ? 'missgynnar' : 'neutral';
      // För få starter på någon av sidorna: kan inte säga något säkert
      if (r.dom !== 'neutral' && (n < 3 || utan.length < 3)) { r.dom = 'neutral'; r.stat += ' · för få starter för att säga något'; }
      // Galopp: om det dåliga mest beror på galopper är det en galopprisk, inte ett dåligt villkor
      const utanG = r.med.filter((x) => !fyll(x));
      if (r.dom === 'missgynnar' && g / n >= 0.3 && utanG.length >= 1 && snittP(utanG) <= pu + 1) {
        r.galopprisk = true;
        r.stat = `galopp i ${g} av ${n} · utan galopp snittplacering ${dec(snittP(utanG))}, annars ${dec(pu)}`;
      } else {
        if (r.dom !== 'neutral') r.stat += ` · snittplacering ${dec(pm)}, annars ${dec(pu)}`;
        if (g / n >= 0.5) r.stat += `, galopp i ${g}`;
      }
    } else if (n >= 2 && r.kanda.length > n) {
      r.dom = 'neutral';
    } else if (n === 1 && r.kanda.length > 1) r.dom = topp(r.med[0]) ? 'svagtPlus' : 'svagtMinus';
  }
  // Starka insatser från tillägg
  const starka = alla.filter((s) => s.tillagg >= 20 && topp(s));
  const extra = [];
  if (starka.length && idag?.tillagg > 0) {
    extra.push({ k: 'starka', etikettText: 'Starka insatser från tillägg', chips: starka.slice(0, 8).map(placering), dom: 'gynnar',
      stat: starka.slice(0, 2).map((s) => `${s.plats}:a från +${s.tillagg} m`).join(' och ') });
  }
  // Villkor som gäller exakt samma starter (t.ex. voltstart, framspår i volt och samma vagn) visas som en rad
  const slaIhop = (lista) => {
    const m = new Map();
    for (const r of lista) {
      const nyckel = r.med ? r.med.map((x) => x.race_id || x.datum).join(',') : r.k;
      const f = m.get(nyckel);
      if (f) { f.etikettText += ' · ' + r.etikettText; f.sammanslagen = true; f.kAlla.push(r.k); } else m.set(nyckel, { ...r, kAlla: [r.k] });
    }
    return [...m.values()].map((r) => (r.sammanslagen ? { ...r, stat: r.stat + ' · samma starter' } : r));
  };
  const gynnar = slaIhop([...rader.filter((r) => r.dom === 'gynnar' && r.k !== 'tillagg'), ...extra, ...rader.filter((r) => r.dom === 'gynnar' && r.k === 'tillagg')]);
  const missgynnar = slaIhop(rader.filter((r) => r.dom === 'missgynnar' && !r.galopprisk)).concat(slaIhop(rader.filter((r) => r.galopprisk)));
  const neutral = slaIhop(rader.filter((r) => r.dom === 'neutral'));
  const nytt = rader.filter((r) => r.ny && !['regn', 'kyla', 'bana'].includes(r.k)).map((r) => ({
    ...r,
    rubrik: r.k === 'kusk' ? `Ny kusk: ${r.v}` : r.k === 'tranare' ? `Ny tränare: ${r.v}` : r.k === 'tillagg' ? (r.v === 'Med tillägg' ? `Tillägg idag (+${idag.tillagg} m)` : 'Inget tillägg idag') : `${r.v} idag`,
    text: (r.senast ? `Senast: ${['kusk', 'tranare'].includes(r.k) ? r.senast : r.senast.toLowerCase()}. ` : '') + (r.med.length ? `Så här förut: ${r.stat}.` : 'Har inte startat så förut.'),
    riktning: r.dom === 'gynnar' || r.dom === 'svagtPlus' ? 'plus' : r.dom === 'missgynnar' || r.dom === 'svagtMinus' ? 'minus' : 'noll'
  }));
  // Klass jämfört med senaste start
  const senKlass = alla.find((s) => s.klass_max)?.klass_max;
  if (idag?.klass_max && senKlass && idag.klass_max !== senKlass) {
    const ner = idag.klass_max < senKlass;
    const lagre = alla.filter((s) => s.klass_max && (ner ? s.klass_max <= idag.klass_max : s.klass_max >= idag.klass_max));
    nytt.push({ k: 'klass', rubrik: ner ? 'Ner i klass' : 'Upp i klass', chips: lagre.slice(0, 8).map(placering),
      text: `Idag upp till ${kr(idag.klass_max)}, senast ${kr(senKlass)}. ` + (lagre.length ? `I den här klassen eller ${ner ? 'lägre' : 'högre'}: ${statText(lagre)}.` : `Har inte startat så ${ner ? 'lågt' : 'högt'} förut.`),
      riktning: lagre.length >= 2 ? (lagre.filter(topp).length / lagre.length >= 0.5 ? 'plus' : lagre.filter(topp).length / lagre.length <= 0.2 ? 'minus' : 'noll') : ner ? 'plus' : 'minus' });
  }
  const plus = nytt.filter((x) => x.riktning === 'plus').length;
  const minus = nytt.filter((x) => x.riktning === 'minus');
  let slutsats = null;
  if (nytt.length) {
    if (formSvag && plus) slutsats = { text: `${plus === 1 ? 'En sak' : `${plus} saker`} är nya idag och har förut gett bra placeringar. Ett möjligt trendbrott`, emot: minus.map((x) => x.v || x.rubrik.toLowerCase()) };
    else if (formBra && minus.length) slutsats = { text: 'Formen är bra, men en del är nytt idag som har gått sämre förut', emot: [] };
    else if (plus) slutsats = { text: `${plus === 1 ? 'En sak' : `${plus} saker`} är nya idag och har förut gett bra placeringar`, emot: minus.map((x) => x.v || x.rubrik.toLowerCase()) };
  }
  const snittAlla = dec(snittP(alla)), topp3Alla = alla.filter(topp).length;
  return { antal: alla.length, snitt, snittAlla, topp3Alla, senaste: senaste.map(placering), formSvag, gynnar, missgynnar, neutral, nytt, slutsats, rader, alla, klass: nytt.find((x) => x.k === 'klass') || null };
}

// Utan anmäld start: vad brukar gå bra och dåligt för hästen
export function oversikt(starter) {
  const alla = (starter || []).filter((s) => s.res && s.res !== 'struken');
  if (alla.length < 3) return null;
  const snitt = alla.filter(topp).length / alla.length;
  const bra = [], dalig = [];
  for (const f of FAKTORER) {
    if (f.baraNy) continue;
    const grupper = new Map();
    for (const s of alla) { const v = f.varde(s); if (!v) continue; const k = f.lika ? norm(v) : v; const g = grupper.get(k) || { v, med: [] }; g.med.push(s); grupper.set(k, g); }
    if (grupper.size < 2) continue;
    const pts = (s) => (s.plats && s.plats < 9 ? s.plats : 9);
    const snittP = (m) => m.reduce((x, s) => x + pts(s), 0) / m.length;
    const dec = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
    const kanda = alla.filter((s) => f.varde(s));
    for (const g of grupper.values()) {
      if (f.dold?.(g.v)) continue;
      const n = g.med.length, t = g.med.filter(topp).length;
      const utan = kanda.filter((s) => !g.med.includes(s));
      if (n < 2 || utan.length < 2) continue;
      const a = t / n, b = utan.filter(topp).length / utan.length, pm = snittP(g.med), pu = snittP(utan);
      const rad = { k: f.k + g.v, etikettText: f.etikett ? f.etikett(g.v) : g.v, chips: g.med.slice(0, 8).map(placering), stat: `${statText(g.med)} · snittplacering ${dec(pm)}, annars ${dec(pu)}`, andel: a, diff: pu - pm };
      const battre = (a - b >= 0.2 && t >= 1) || pu - pm >= 1.5;
      const samre = a < 0.5 && (b - a >= 0.2 || pm - pu >= 1.5);
      if (battre && !samre) bra.push(rad); else if (samre && !battre) dalig.push(rad);
    }
  }
  return { antal: alla.length, gynnar: bra.sort((a, b) => b.diff - a.diff).slice(0, 6), missgynnar: dalig.sort((a, b) => a.diff - b.diff).slice(0, 6) };
}

// Jämförelsen mellan ett valt tidigare lopp och dagens lopp.
// alla: hästens starter nyast först (för vila och regnstatistik).
const dagText = (n) => `${n} ${n === 1 ? 'dag' : 'dagar'}`;
const dagarMellan = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
const platsText = (s) => (!s ? '–' : s.plats ? `${s.plats}:a` : s.galopp || s.res === 'galopp' ? 'galopp' : s.res === 'disk' ? 'disk' : s.res === '0' || s.res === 0 ? 'utanför pris' : s.res || '–');
const procentText = (s) => (s.spelprocent != null ? `${s.spel ? s.spel.toUpperCase() + ' ' : ''}${String(Math.round(s.spelprocent * 10) / 10).replace('.', ',')} %` : null);
export function jamforLopp(idag, valt, alla) {
  const fore = (d) => (alla || []).find((x) => x.datum < d);
  const vilaV = fore(valt.datum), vilaI = fore(idag.datum);
  const spT = (s) => (s.spar ? `${s.spar}${sparGrupp(s.spar, s.startmetod) ? ` (${sparGrupp(s.spar, s.startmetod).toLowerCase().replace(' 1–4', '').replace(' 5–8', '')})` : ''}` : null);
  const regnStat = () => { const m = (alla || []).filter((x) => x.vader && x.vader.regn >= 1 && x.datum < idag.datum); return m.length ? ` – ${m.filter(topp).length} av ${m.length} topp 3 i regn` : ''; };
  const kandaKuskar = (alla || []).filter((x) => x.datum < idag.datum).slice(0, 3).map((x) => norm(x.kusk));
  const rader = [
    { namn: 'Placering', v: platsText(valt), i: idag.resultat ? (/^\d+$/.test(idag.resultat) ? idag.resultat + ':a' : idag.resultat) : '–', info: true },
    { namn: 'Kusk', v: valt.kusk, i: idag.kusk, kom: () => (kandaKuskar.includes(norm(idag.kusk)) ? 'Annan kusk än då' : 'Ny kusk idag') },
    { namn: 'Startmetod', v: valt.startmetod && valt.startmetod + 'start', i: idag.startmetod && idag.startmetod + 'start' },
    { namn: 'Distans', v: valt.distans && `${valt.distans.toLocaleString('sv-SE')} m`, i: idag.distans && `${idag.distans.toLocaleString('sv-SE')} m`, kom: () => (idag.distans < valt.distans ? 'Kortare idag' : 'Längre idag') },
    { namn: 'Spår', v: spT(valt), i: spT(idag), kom: () => { const r = (s) => (s.startmetod === 'Volt' ? (s.spar <= 7 ? 1 : 3) : s.spar <= 4 ? 1 : s.spar <= 8 ? 2 : 3); return r(idag) < r(valt) ? 'Bättre spår idag' : r(idag) > r(valt) ? 'Sämre spår idag' : null; } },
    { namn: 'Tillägg', v: valt.distans ? (valt.tillagg > 0 ? `+${valt.tillagg} m` : 'Inget') : null, i: idag.distans ? (idag.tillagg > 0 ? `+${idag.tillagg} m` : 'Inget') : null, kom: () => (idag.tillagg > 0 ? 'Tillägg idag' : 'Inget tillägg idag') },
    { namn: 'Skor', v: skorText(valt.skor), i: skorText(idag.skor) || 'Anmäls närmare start', saknas: !skorText(idag.skor) },
    { namn: 'Vagn', v: valt.vagn, i: idag.vagn || 'Anmäls närmare start', saknas: !idag.vagn },
    { namn: 'Banans underlag', v: underlagText(valt.underlag), i: underlagText(idag.underlag) },
    { namn: 'Väder', v: valt.vader && `${valt.vader.regn >= 1 ? 'regn' : 'uppehåll'}, ${String(Math.round(valt.vader.temp)).replace('-', '−')}°`, i: idag.vader && `${idag.vader.regn >= 1 ? 'regn' : 'uppehåll'}, ${String(Math.round(idag.vader.temp)).replace('-', '−')}°`,
      jmf: (a, b) => a.split(',')[0] === b.split(',')[0], kom: () => (idag.vader.regn >= 1 ? 'Regn idag' + regnStat() : 'Uppehåll idag') },
    { namn: 'Klass', v: valt.klass_max && `upp till ${kr(valt.klass_max)}`, i: idag.klass_max && `upp till ${kr(idag.klass_max)}`, kom: () => (idag.klass_max < valt.klass_max ? 'Lägre klass idag' : 'Högre klass idag') },
    { namn: 'Vila före loppet', v: vilaV && dagText(dagarMellan(valt.datum, vilaV.datum)), i: vilaI && dagText(dagarMellan(idag.datum, vilaI.datum)),
      jmf: (a, b) => Math.abs(parseInt(a) - parseInt(b)) <= 7 },
    { namn: 'Bana', v: valt.bana, i: idag.bana },
    { namn: 'Odds', v: valt.odds && String(valt.odds).replace('.', ','), i: idag.odds && String(idag.odds).replace('.', ','), info: true, kom: () => (Number(idag.odds) < Number(valt.odds) ? 'Mer spelad idag' : 'Mindre spelad idag') },
    { namn: 'Spelprocent', v: procentText(valt), i: procentText(idag), info: true }
  ].filter((r) => r.v || (r.i && !r.saknas));
  for (const r of rader) {
    if (r.namn === 'Placering') { r.tecken = '–'; continue; }
    if (!r.v || !r.i || r.saknas) { r.tecken = '–'; continue; }
    r.lika = r.jmf ? r.jmf(r.v, r.i) : norm(r.v) === norm(r.i);
    r.tecken = r.lika ? '=' : '≠';
    if (!r.lika && r.kom) r.kommentar = r.kom();
  }
  const jamforda = rader.filter((r) => r.tecken !== '–' && !r.info);
  const lika = jamforda.filter((r) => r.lika).length, olika = jamforda.filter((r) => !r.lika);
  const viktiga = olika.filter((r) => r.kommentar && ['Kusk', 'Väder', 'Spår', 'Tillägg', 'Distans', 'Klass'].includes(r.namn)).slice(0, 2).map((r) => r.kommentar.split(' – ')[0].replace(' idag', '').toLowerCase());
  const saknas = rader.filter((r) => r.saknas).map((r) => r.namn.toLowerCase());
  return { rader, lika, olika: olika.length, viktiga, saknas, platsText: platsText(valt) };
}
